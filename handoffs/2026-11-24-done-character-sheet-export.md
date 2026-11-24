# Done: character-sheet export (slice 1)

Author: Builder subagent (Claude Sonnet). Needs review by a different model.

## What was built (paths under apps/web/src)
- `lib/export/character-sheet.ts`: pure formatter. `orderSheetFields` (schema order and labels, extras last), `FIELD_FORMATTERS` (all 11 primitives), `formatSheetMarkdown`, `buildSheetJson`, `characterSheetExportV1` (Zod), `sanitizeFileName`, `sheetFileName`.
- `lib/export/visible-sheet.ts`: `getVisibleSheet(storyId, entityId, userId)`, the single server-side gate. Returns null for non-members, missing, hidden or cross-story entities. `privateFields` is always `[]` until slice 4; later slices change only this function.
- `app/api/stories/[storyId]/entities/[entityId]/sheet-export/route.ts`: `GET ?format=markdown|json&private=include|exclude`. 401 signed out, 400 bad params, 404 null sheet, 500 generic error. Headers: attachment with ASCII and UTF-8 filename, `Cache-Control: private, no-store`, nosniff.
- `app/stories/[storyId]/entities/[entityId]/export-sheet-button.tsx`: two `<a download>` links (Markdown, JSON).
- Button placed in the entity page header (`page.tsx`, import plus header wrapper next to "Back to entities").

## Visibility enforcement
Server-side only. The route uses the session user from `requireUserForApi()`; the query string never carries a user, role or visibility flag (tested). `getVisibleSheet` uses the user-scoped client (RLS `entities_select`) plus an explicit `story_members` check and a story_id match. `private=include` only emits what `getVisibleSheet` returned in `privateFields`, which is empty now.

## Checks (from apps/web)
- `npx vitest run`: Test Files 202 passed (202); Tests 2582 passed | 1 skipped (2583).
- `npm run typecheck`: exit 0, no errors.
- Grep for genre/universe/media literals in the new files: only the word "universe" in a comment and the existing `getUniverseVersion`/`universe_id` schema lookup in visible-sheet.ts; no branching on it.
- No build run, no db commands, no migration, no history row (read-only).

## Tests added
`lib/export/character-sheet.test.ts`, `lib/export/visible-sheet.test.ts`, `sheet-export/route.test.ts`: player/spectator sheet, non-member nothing, hidden and cross-story entity refused, file-name sanitising, both formats round-trip, 401/400/404/500, no private data by default.

## Deviations and skipped
- Task 1.3: two plain download links, not a menu; the "Include private sections" toggle is deferred to slice 4 (task text says hidden until then).
- Task 1.2: JSON is built by `buildSheetJson` and validated by the schema in tests rather than re-parsed in the route.
- Dots in file names are collapsed (`Kira/../Vale` becomes `Kira.Vale.md`).
- Bug fixed during work: raw U+2028 characters in a regex literal broke parsing; replaced with `\u` escapes.

## Open questions for the owner
- Removed and inactive entities are exported, matching what the page shows. Should they be refused?
- Spectators get the same public sheet as players.
