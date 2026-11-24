# Review: character-sheet export (slice 1)

Reviewer: Claude Opus subagent. The author was Claude Sonnet, so this is a review by a different model.
Scope: read-only review of the files listed in `2026-11-24-done-character-sheet-export.md`, judged against `openspec/changes/player-privacy-and-profiles/specs/character-sheet-export/spec.md` and `design.md` §7. No code was edited, and I ran no database, git-write or build commands.

## Verdict: REQUEST CHANGES

The formatter, the route's structure, the headers and the privacy model are mostly sound. Four issues must be fixed before merge:
- The data path probably fails for every viewer once it runs against real RLS (F1).
- The JSON contract does not match the spec, and the done note does not list this deviation (F2).
- Two input cases produce a 500 instead of a clean 404 or a download (F3, F4).

## Findings

### Fix now

**F1 (high). `apps/web/src/lib/export/visible-sheet.ts:26-53`: the user-scoped reads will probably fail with "permission denied" (42501), giving a 500 for every viewer.**
- The function reads three tables with the user-scoped `createClient()`: `story_members`, `entities` and `stories`. All three SELECT policies call `is_story_member(...)`.
- `supabase/migrations/20260813000001_harden_helper_functions.sql:28` revokes EXECUTE on `is_story_member(uuid)` from `public, anon, authenticated`. No later migration grants it back.
- The SQL tests rely on that state:
  - `supabase/tests/dice_resolution.sql:243` expects "already blocked (policy helper not executable)".
  - `dice_resolution.sql:245` and `:278`, and `supabase/tests/story_members_write_grants.sql:84-86`, grant EXECUTE temporarily so their simulations can reach the policy at all.
- No existing app code reads these tables with the user-scoped client. Everything uses the service role (`lib/engine/entities.ts:155-174`, `getEntity` plus `assertMember`) or a SECURITY DEFINER RPC (`load_private_universe_for_viewer`).
- Lines 35, 44 and 53 turn any query error into a throw, which the route returns as a generic 500 (`route.ts:34-35`).
- The unit tests mock the Supabase client, so they cannot see this.
- **Not confirmed live**, because database commands were out of scope. Manager: confirm with a local check before deciding. For example, as `authenticated`, run `select role from story_members where story_id = ...`, or call the route once against `npx supabase start`.
- Fix options:
  - (a) For slice 1, mirror the page exactly: service-role reads gated by the existing membership helper, filtered with `.eq('id', entityId).eq('story_id', storyId)`. Before slice 4 this gives the same visibility as the page.
  - (b) Add a SECURITY DEFINER RPC that resolves the viewer from `auth.uid()`, in the pattern of `load_private_universe_for_viewer`. Slice 4 will need this anyway for private fields.

  The spec says "user-scoped client so RLS decides". If option (a) is chosen, record that as an accepted, temporary deviation. Either way, add one integration or SQL test that runs the real read path as `authenticated`.

**F2 (high). `apps/web/src/lib/export/character-sheet.ts:163-190`: the JSON shape does not match the declared contract.**
design.md §7 and the spec declare:
`{ format: "storyforge.character-sheet", version: 1, exportedAt, story: {id, title}, entity: {id, type, name, status}, fields: [{key, label, type, value}], privateFields?: [...] }`.

The built schema differs as follows:
- `format` is `'storyforge.character-sheet.v1'` (line 171). The spec has a bare format string plus a separate `version: 1`.
- `version`, `exportedAt` and `story { id, title }` are missing.
- `entity.status` is missing. `visible-sheet.ts:40` does not select `status`.
- `privateFields` is required (line 174). The spec makes it optional.
- `exportFieldSchema.type` is `z.string().nullable()` (line 166). It could be the `FieldType` enum (nullable) at no cost.

The done note does not list this as a deviation. `character-sheet.test.ts:104-112` locks in the wrong shape. This JSON is meant to be the stable import contract, so correct it now while nothing depends on it. Update the test so it asserts the spec's keys.

**F3 (medium). `route.ts:30-33` and `visible-sheet.ts:32,41,51`: path ids are not validated.**
- A non-UUID `storyId` or `entityId` reaches Postgres as a uuid filter. That raises 22P02, which becomes a thrown error and a 500.
- The spec wants unknown or unreadable sheets to return 404.
- Fix: validate both params with `z.uuid()` in the route and return 404 if either is invalid, before any read. Add a route test.

**F4 (medium). `character-sheet.ts:208` together with `route.ts:59`: a lone surrogate can produce an unhandled 500.**
- `.slice(0, MAX_BASE_NAME)` counts UTF-16 code units, so it can cut an astral character (an emoji, or an unusual CJK character) in half. Example: 59 ASCII characters followed by an emoji leaves a lone high surrogate.
- `encodeURIComponent(fileName)` on line 59 then throws `URIError`.
- Line 59 is outside the try/catch, so this is an unhandled exception rather than the route's generic 500.
- Fix: truncate by code points (`Array.from(s).slice(0, 60).join('')`), or strip lone surrogates, and add a test with a 59-character name plus an emoji.

### Owner decision, or fix before slice 4

**M1. `character-sheet.ts:149-161`: field values go into the Markdown raw.**
- Only the name, type and labels pass through `oneLine`. Values from `scalar`, `capabilities` and `mapLines` are emitted as written.
- Any member who can edit an entity's data (for example, a player editing their own character) can therefore insert in a value:
  - `## ` headings or `---` rules;
  - a fake `# Private (visible to you)` section;
  - raw HTML;
  - `javascript:` links;
  - remote images (`![](https://...)`). Obsidian and many other viewers load these automatically, which reveals the reader's IP address.
- The page renders values through the sanitised `renderNarrativeMarkdown`, so this risk exists only in the export file.
- Severity today is low, because this is a downloaded file and the content is visible to every member anyway. It becomes a real spoofing problem in slice 4, when the "Private" heading starts to carry meaning.
- Recommendation: escape any line-leading `#`, `>` or `---`, and HTML-escape `<` in values. Alternatively, put multi-line values in an indented or fenced block. Add a test where a value tries to inject a heading.

**M2. `character-sheet.ts:210`: the reserved-name check matches only the whole stem.**
- Windows also reserves `CON.txt`-style names, so a stem like `CON.foo` (which becomes `CON.foo.md`) still hits a reserved device name.
- Fix: match `^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$`. Low priority.

**M3. Signed-out users get 401 (`route.ts:18-19`), while the spec says share-link viewers get 404.**
- This is acceptable: the 401 is returned before any lookup, so it reveals nothing about whether a sheet exists. The route test confirms that no read happens.
- Recommendation: accept, and add a note to the spec.

## Check-by-check

1. **Privacy parity with the page.**
   - Results by role:
     - Player, spectator, GM and owner: see the full `entity.data` on the page (`EntityStateView` renders every key). The export emits the same `data` in schema order, then the extra keys. They match.
     - Non-member: `notFound()` on the page and null, then 404, on the export. They match.
   - No GM-only flag in the field schema, hidden-entity column or app-layer stripping exists today, so there is nothing the page hides that the export could leak.
   - `private=include|exclude` is inert: `privateFields` is always `[]` (`visible-sheet.ts:68`), and `exclude` drops them again (`route.ts:44`).
   - The query string carries no user or role, and this is tested.
   - Is the user-scoped client plus the membership check enough? Logically yes, but see F1: under current grants it probably does not work at all.
2. **Route safety.**
   - Good:
     - Session-only auth.
     - Story match enforced (`visible-sheet.ts:42,46`).
     - `Cache-Control: private, no-store`.
     - `X-Content-Type-Options: nosniff`.
     - Correct content types.
     - `attachment` disposition.
     - The ASCII fallback is safe, because the sanitiser removes `"`, `\`, CR and LF before quoting.
     - Errors are generic.
   - Gaps: F3 (ids not validated) and F4 (surrogate).
3. **Markdown, JSON and Zod.**
   - Markdown: see M1.
   - JSON: see F2.
   - The Zod parse does run, inside `buildSheetJson` (`character-sheet.ts:184`). The done note's "validated in tests rather than re-parsed in the route" is therefore inaccurate: the route does parse, through `buildSheetJson`.
   - Rule 7 covers AI structured output, and this is not AI output, so the current single parse is acceptable.
4. **Rule 1.** Pass.
   - `FIELD_FORMATTERS` is a `Record<FieldType, ...>` that covers all 11 primitives.
   - Undeclared fields fall back to runtime shape.
   - There is no genre, universe or media-type branching. `universe_id` is used only to look up the schema.
5. **Deviations.**
   - Task 1.3 (two links, toggle deferred): **accept**. The spec hides the toggle until private values exist.
   - Task 1.2 (JSON validated in tests): **accept, but correct the note**. The route does parse.
   - Dot collapse (`Kira.Vale.md`): **accept**.
   - U+2028 regex fix: **accept**.
   - Unlisted JSON shape change: **reject** (F2).
6. **Tests.**
   - The tests do assert what they claim, but:
     - The mocked Supabase client hides F1.
     - "refuses an entity RLS hides" (`visible-sheet.test.ts:61`) only tests a missing row, not an RLS-hidden one.
     - The JSON test locks in the wrong shape (F2).
     - Missing tests: a surrogate or emoji name, value-side Markdown injection, a non-UUID id, and an integration test against real RLS.
   - Cosmetic: stray indentation at `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx:70`.

## Owner-decision recommendations

- **Removed or inactive entities.** Recommend continuing to export them, as the page shows them. Also add `entity.status` to the JSON (the spec needs it anyway, F2) and a `Status:` line under `Type:` in the Markdown, so a reader can tell when a sheet is not active.
- **Spectators.** Recommend keeping the public sheet for spectators, as design.md §7 already says. Whether spectators should see full entity data at all is a page-level visibility question for the privacy slices, not something the export should decide on its own.

## Checks run (from `apps/web`)

`npx vitest run src/lib/export "src/app/api/stories/[storyId]/entities" "src/app/stories/[storyId]/entities"`
```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  8 passed (8)
      Tests  38 passed (38)
   Start at  02:50:12
   Duration  558ms (transform 370ms, setup 0ms, import 1.72s, tests 62ms, environment 0ms)

EXIT=0
```

`npm run typecheck`
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

Not run, as the handoff ruled out: the full suite, the build, and any database checks. F1 therefore remains unconfirmed against a live database.
