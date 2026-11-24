# Done: character-sheet export, review fixes (slice 1, round 2)

Author: Claude Sonnet (Builder). Needs review by a different model. Scope: `apps/web/src/lib/export/*`, the sheet-export route and its tests, `tasks.md` task 1.2 wording.

## Fixes and root causes

- **F1 (service-role path).** Root cause: `visible-sheet.ts` read `story_members`, `entities` and `stories` with the user-scoped client, whose policies call `is_story_member`, and EXECUTE on that is revoked from `authenticated`. Now it does `isMember(storyId, session user)` first, then `getEntity` and `getStory` (the entity page's helpers, service role, each re-asserting membership) and requires `entity.storyId === storyId`. `EntityNotFoundError`, `NotAMemberError` and `StoryNotFoundError` become null (404). No migration, RPC or database command. Tests mock the engine helpers: non-member never reaches `getEntity`, cross-story, missing, and unreadable-story entities return null, spectator gets the sheet.
- **F2 (JSON contract).** Root cause: the first version invented `format: '...v1'` and omitted fields. Schema is now `format 'storyforge.character-sheet'`, `version 1`, `exportedAt`, `story {id,title}`, `entity {id,type,name,status}`, `fields` (type is the 11-value enum or null), `privateFields` optional (emitted only when non-empty). The old test that locked in the wrong shape was rewritten.
- **F3 (ids).** Root cause: ids went to Postgres unchecked (22P02 gave a 500). The route checks both against a UUID-shaped regex after the 401/400 checks and returns 404 before any read. The regex is deliberately looser than Zod's strict version-bit check.
- **F4 (file names / headers).** Root cause: `.slice(0, 60)` cut UTF-16 units and `encodeURIComponent` ran outside any try. `sanitizeFileName` now strips lone surrogates, truncates by grapheme (`Intl.Segmenter`), then trims. Header building and body building are inside the handled path; a failing name falls back to `character-sheet.md|json`, a failing body to a generic 500.
- **M1 (Markdown injection).** Root cause: only name, type and labels went through `oneLine`; values were raw. New `mdText` escapes backslash, `<`, `>`, `[`, `]`, backtick, `*`, and a line-leading `# - + = ~ |` or `1.`/`1)`. Applied to values, map keys, capability name/tags/description/notes, and the heading, Type, Status and label lines. JSON stays raw. Hostile-value tests added (headings, `---`, fake Private section, lists, `<img>`, remote image, `javascript:` link, capability and map content).
- **M2 (reserved names).** Root cause: check matched the whole stem only. Now `^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\..*)?$`, so `CON.foo` returns the fallback. `console` is still allowed.

Owner-decision defaults built: removed/inactive entities still export, with `entity.status` in JSON and a `Status:` line in Markdown; spectators keep the public sheet; signed-out stays 401.

## Task 1.2 wording corrected

The old note said the JSON is not re-parsed in the route. That was wrong: the route does parse it, through `buildSheetJson` (`characterSheetExportV1.parse`). `tasks.md` line 12 is corrected. The old done note `2026-11-24-done-character-sheet-export.md` was not edited; this section supersedes it.

## Deviations from the spec (full list)

1. Task 1.3 is two download links, not a menu; the include-private toggle is deferred to slice 4.
2. Service-role reads behind session-derived membership instead of "user-scoped client so RLS decides" (F1). Temporary; slice 4 likely needs a SECURITY DEFINER path.
3. File-name dots: runs of `.` collapse to one (`Kira/../Vale` becomes `Kira.Vale.md`).
4. Removed/inactive entities export (owner default).
5. Spectators get the public sheet (owner default).
6. Signed-out gets 401 where the spec says 404 for share-link viewers (nothing is read first, so nothing leaks).
7. The control-character regex uses `\u2028`/`\u2029` escapes (raw characters broke parsing).
8. `private=include|exclude` is inert until slice 4.

## Checks (from `apps/web`)

`npx vitest run`: `Test Files 202 passed (202)`, `Tests 2596 passed | 1 skipped (2597)`.
`npm run typecheck`: `tsc --noEmit` printed no errors.
Not run: `npm run build`, any database or supabase command.

## Not done

- **No SQL/integration test for the real read path.** `supabase/**` is outside my scope and I may not run database commands, so I did not add one. The Manager should confirm locally that, with the real grants, the route returns a sheet for a member and 404 for a non-member (`npx supabase start`, call the route once). The unit tests mock the engine helpers and cannot prove this.
- Stray indentation in `page.tsx` (~line 70) left as is; cosmetic.
- During this round `character-sheet.ts` was accidentally emptied by a failed edit script and was restored from my last full write, then the fixes were reapplied; the final file is covered by the passing suite above.
