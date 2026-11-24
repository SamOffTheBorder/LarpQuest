# Review: character-sheet export, fix round 2

Reviewer: Claude Opus (Builder was Claude Sonnet, so this is a different model). Read-only review: no database or model calls, no build, no code edits.
Reviewed against: `2026-11-24-done-character-sheet-export-review.md` (round 1 findings), `2026-11-24-done-character-sheet-export-2.md` (builder done note), the code as it is on disk now.

## Verdict: APPROVE

All four fix-now items (F1-F4) and both Markdown/file-name items (M1, M2) are fixed in the code. The three owner-decision defaults are built as recommended. Nothing blocks merging the slice, but **the real read path has not been checked against a database**. The Manager should run the live check below before calling slice 1 done. The minor notes at the end are optional.

## F1: access path (service role behind session membership). Fixed

Files: `apps/web/src/lib/export/visible-sheet.ts:28-66`, `apps/web/src/app/api/stories/[storyId]/entities/[entityId]/sheet-export/route.ts:18-44`.

The route goes through these steps in order:

1. **401 if signed out** (`route.ts:18-21`), before anything is read.
2. **400 for bad options** (`route.ts:23-28`).
3. **404 for an id that is not shaped like a UUID** (`route.ts:31-34`).
4. **`getVisibleSheet(storyId, entityId, user.id)`**. The user id comes only from `requireUserForApi()`. Query parameters such as `?userId=` are ignored, and `route.test.ts:49-52` checks this.

Inside `getVisibleSheet`:

- **Membership is decided first.** `isMember(storyId, userId)` runs at `visible-sheet.ts:33`, before any entity or story read. `isMember` (`lib/engine/membership.ts:28`) reads `story_members` with the service role, filtered on both `story_id` and `user_id`, and throws if the read errors. A thrown error becomes a 500 in the route and never a sheet. A non-member gets null, then 404. `visible-sheet.test.ts:61-65` checks that `getEntity` is never called for a non-member.
- **The entity must belong to the story in the path.** `getEntity(entityId, userId)` (`lib/engine/entities.ts:155-174`) reads the entity by id with the service role. It then calls `assertMember(row.story_id, userId)` on the entity's **own** story. After that, `visible-sheet.ts:37` requires `entity.storyId === storyId`. That leaves two cross-story cases:
  - The user is a member of story A only and asks for A's path with an entity from story B. `assertMember` throws `NotAMemberError`, which becomes null, then 404.
  - The user is a member of both stories. The story check at line 37 returns null, then 404.
  - A random UUID that matches no entity throws `EntityNotFoundError`, which becomes null, then 404.
  - **No path returns a sheet to a non-member or to a member of another story.**
- **`getStory`** (`lib/engine/stories.ts:176-182`) checks membership a third time through `requireMember`, then reads the story. Only `title`, `universeId` and `universeVersion` are used. The model config, ledger and other columns are not copied into the sheet.
- **The error mapping is narrow.** Only `EntityNotFoundError`, `NotAMemberError` and `StoryNotFoundError` become null (`visible-sheet.ts:57-63`). Anything else is rethrown, and the route turns it into a generic 500 that does not leak the error (`route.ts:39-41`, checked by `route.test.ts:67-72`).

**Matches the entity page.** The page (`app/stories/[storyId]/entities/[entityId]/page.tsx:32-46`) uses the same `getEntity`, the same `entity.storyId !== storyId` check and the same `getStory`. It shows the full `entity.data` to every member through `EntityStateView` (line 78), with no role filter. The export returns the same `entity.data` keys, sorted by `orderSheetFields`, plus:

| Extra field | Already visible to members? |
|---|---|
| `status` | Yes: the entity browser shows a status badge (`entity-browser.tsx:107`) |
| `storyTitle` | Yes: shown on the story pages |
| `privateFields` | Hard-coded `[]` (`visible-sheet.ts:54`). The route also empties it unless `private=include` (`route.ts:49`) |

The export therefore returns nothing the page hides from the same viewer. On one point it is stricter than the page. For a non-member, the export returns 404, while the page lets `NotAMemberError` reach an error page (`page.tsx:35-39` catches only `EntityNotFoundError`). That difference is in the page, is outside this slice, and leaks nothing, so it is not a finding here.

**Note (not blocking).** For a member of story A who guesses an entity id from story B, `getEntity` does read B's row with the service role before `assertMember` rejects the request. Nothing is returned, and the 404 is the same as for a missing id, so this is not a leak. The page has the same behaviour. A future tightening could add `.eq('story_id', storyId)` to an export-specific read.

**Deviation accepted for now.** The export uses service-role reads instead of the spec's "user-scoped client so RLS decides". The reason is real: EXECUTE on `is_story_member` is revoked from `authenticated` (migration `20260813000001`, line 28). The deviation is recorded in the doc comment at `visible-sheet.ts:20-23` and in the done note as deviation 2. Slice 4 (private sections) must not extend this pattern without a SECURITY DEFINER or per-field visibility design, because that is where hiding fields starts to matter.

## F2: JSON contract. Fixed

`character-sheet.ts:189-228`. The schema now has:

- `format: z.literal('storyforge.character-sheet')`
- `version: z.literal(1)`
- `exportedAt`
- `story {id, title}`
- `entity {id, type, name, status}`
- `fields[]`, where `type` is the 11-value enum or null
- `privateFields` as an optional field, emitted only when it is not empty (line 226)

This matches design section 7. `buildSheetJson` parses the object through the schema before it returns. The tests check the envelope in `character-sheet.test.ts:105-125` and in `route.test.ts:113-122`.

## F3: ids that are not UUIDs. Fixed

`route.ts:11,31-34`. Both ids are checked against a UUID-shaped regex. A failure returns 404 before any read, so Postgres never sees a malformed id (no 22P02 error, so no 500). The check is deliberately looser than Zod's version-bit check, which is fine because Postgres accepts any UUID that is valid hex. Tested in `route.test.ts:100-104`.

## F4: file names and Content-Disposition. Fixed

- `sanitizeFileName` (`character-sheet.ts:250-265`):
  - strips lone surrogates before NFKC normalisation;
  - truncates by grapheme with `Intl.Segmenter` (lines 235-243);
  - trims after truncating.
- `dispositionFor` (`route.ts:75-83`) is wrapped in a try block, with a fixed fallback name.
- Body and headers are both built inside the handled path (`route.ts:55-71`).

Tests: `character-sheet.test.ts:184-193` covers emoji at the cut point, a lone surrogate and a regional-indicator flag. `route.test.ts:106-111` covers the full route.

Note: the limit is 60 graphemes, not 60 bytes. A name made of long zero-width-joiner or combining sequences could still give a long encoded header. That cannot break the download, and the fallback covers an encoding failure. Cosmetic only.

## M1: Markdown injection. Fixed

`mdText` (`character-sheet.ts:81-90`) escapes:

- backslash;
- `<` and `>` (written as HTML entities);
- `[`, `]`, backtick and `*`;
- a `#`, `-`, `+`, `=`, `~` or `|` at the start of a line, or `1.` / `1)`.

It is applied to:

- scalar values (line 94) and stringified objects (line 96);
- map keys (line 108);
- capability names, tags and details (lines 125-132). Details are escaped before they are indented, so the start-of-line rule still holds.
- the name, `Type:`, `Status:` and every heading label (lines 171-183).

The only unescaped text is the fixed `# Private (visible to you)` heading, which is written by the code. Tests in `character-sheet.test.ts:135-170` check that a value cannot forge any of these:

- headings or `---`;
- a fake Private section;
- lists;
- `<img>`, a remote image or a `javascript:` link;
- hostile content in capabilities or maps.

The JSON stays raw by design (`character-sheet.test.ts:127-132`).

Minor gaps, both cosmetic and not security issues:

- `_` emphasis is not escaped.
- A bare `https://...` may auto-link in some viewers. It would still not load anything by itself.

## M2: reserved Windows names. Fixed

`character-sheet.ts:263` uses `^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$` (case-insensitive), so `CON.foo` and `NUL.txt.bak` fall back to `character-sheet`, while `console` is still allowed. Tested at `character-sheet.test.ts:194-199`.

## Owner-decision defaults. Built as recommended

| Default | Where it is built | Tested in |
|---|---|---|
| Removed or inactive entities still export, with their status | JSON: `entity.status`, `character-sheet.ts:224`. Markdown: a `Status:` line, `character-sheet.ts:174`. `getEntity` does not filter on status. | `character-sheet.test.ts:139-141` |
| Spectators get the public sheet, because spectators are members and `isMember` does not check role | `visible-sheet.ts:33` | `visible-sheet.test.ts:57-59` |
| A signed-out request gets 401, not 404. Nothing has been read at that point, so nothing leaks. | `route.ts:18-21` | `route.test.ts:43-47` |

## Regression read of `character-sheet.ts` (whole file, lines 1-271)

I read the whole file rather than the diff, because it was emptied and rewritten during this round. It has no regressions:

- `humaniseKey` and `orderSheetFields` are unchanged from round 1. Schema fields come first in schema order, then extra fields.
- `FIELD_FORMATTERS` is still a total `Record<FieldType, ...>` over the 11 primitives, so dispatch is on the field primitive with no genre conditionals (project rule 1).
- Values the schema does not declare are formatted by their runtime shape.
- `sheetFileName` and the `-with-private` suffix are unchanged.
- No imports were lost.
- The `server-only` boundary is unchanged: `character-sheet.ts` is still pure, and `visible-sheet.ts` keeps `import 'server-only'`.

One maintainability note: `FIELD_TYPES` (lines 189-192) is a second copy of the `FieldType` union. If a 12th primitive is added to the schema, `z.enum(FIELD_TYPES)` will reject it at runtime, which would turn the export into a 500. `FIELD_FORMATTERS` would fail typecheck in that case, but the enum would not. Suggestion: `] as const satisfies readonly FieldType[]` plus a type-level check that the two are equal, or derive `FIELD_TYPES` from the schema module.

## Tests: do they test what they claim

Yes, at the unit level.

- **`visible-sheet.test.ts`** mocks `isMember`, `getEntity` and `getStory`. It covers:
  - the member happy path (status, title, `privateFields` empty);
  - a spectator;
  - a non-member, never reaching `getEntity`;
  - a missing entity;
  - `NotAMemberError` from `getEntity`;
  - an entity from another story.

  It does not cover `StoryNotFoundError` from `getStory` or the universe-pinned schema branch. Both are small gaps.
- **`route.test.ts`** mocks `getVisibleSheet`. It covers:
  - 401, 400 and 404;
  - non-UUID ids;
  - the session user, with the query user id ignored;
  - a 500 that does not leak the error;
  - headers;
  - private values dropped by default and included only on request;
  - the JSON envelope;
  - the emoji file name.
- **`character-sheet.test.ts`** covers formatting, escaping, JSON validation and file names, as listed above.

All three files mock the engine helpers. None of them can prove the real grants, policies or service-role client behave as assumed.

## Live check still required (Manager, before calling slice 1 done)

The dev server is not running and there is no database or integration test, so **the real read path is unverified**. A live check against `npx supabase start` with the real migrations and grants must cover:

1. **Members of each role get 200.** Sign in as the story owner, a GM, a player and a spectator in turn. For each one, request `GET /api/stories/<sid>/entities/<eid>/sheet-export` and the same URL with `?format=json`. Each should return 200 with the correct `status`, the story title, and fields that match what the entity page shows.
2. **A non-member gets 404.** Sign in as a real user who is not in the story; the same URL returns 404.
3. **Cross-story requests get 404.** Use a user who is a member of story A only: story A's id with an entity id from story B returns 404. Then repeat with a user who is a member of both stories; it still returns 404.
4. **Other bad ids get 404.** A random valid UUID as the entity id returns 404. A non-UUID in either id position returns 404, not 500, and Postgres logs no 22P02 error.
5. **Signed out gets 401.** No session cookie returns 401.
6. **Headers on a 200.** Check `Cache-Control: private, no-store`, `Content-Disposition: attachment; ...` with both `filename` and `filename*`, the correct `Content-Type`, and `X-Content-Type-Options: nosniff`.
7. **A removed or inactive entity** exports, with that status in both formats.
8. **Universe pinning.** A story pinned to a universe version gives fields in schema order with schema labels. A story with no universe still exports, with keys in their stored order.
9. **Unusual names.** Names with emoji, slashes or `CON` download with a safe file name in a real browser (Chrome and one other browser).
10. **No service-role errors.** The server log shows no service-role or "permission denied" errors during any of the calls above.

## Not blocking, for the Manager

- The stray indentation at `page.tsx:70-71` is still there. It is cosmetic.
- The `FIELD_TYPES` copy of the union could drift (see above).
- Unit tests for the `StoryNotFoundError` mapping and the universe-pinned branch in `visible-sheet.test.ts` would be nice to have.
- Slice 4 must replace or narrow the service-role path before any private field is filled in.

## Checks run (from `apps/web`)

`npx vitest run src/lib/export "src/app/api/stories/[storyId]/entities" "src/app/stories/[storyId]/entities"`:

```
 Test Files  8 passed (8)
      Tests  52 passed (52)
   Start at  03:00:13
   Duration  587ms (transform 452ms, setup 0ms, import 1.84s, tests 92ms, environment 0ms)

EXIT=0
```

`npm run typecheck`:

```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

Not run: `npm run build`, the full vitest suite (the builder reports 202 files, 2596 passed and 1 skipped; I did not re-run it), and any database, supabase or dev-server command.
