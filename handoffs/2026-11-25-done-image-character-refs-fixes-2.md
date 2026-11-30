# Done: character refs fixes, round 2 (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-image-character-refs-fixes-2.md`.

## Done
1. Path check (finding 1): `character-refs-loader.ts` now uses `isTrustedPath`. The path must start with `<story>/<entity>/` and the rest must match `^[A-Za-z0-9._-]+$` and not be `.` or `..`. That rejects `..`/`.` segments, `//`, extra `/`, backslash, `%`, control characters and an empty file part.
2. Same-name order (finding 2): the `entities` query now selects `created_at` and orders by `created_at` then `id`. The loader also sorts in code by the same keys, because the fake client (and any row order) ignores `.order`. Equal-length names keep that order in `pickDepictedCharacters` (stable sort). Result: the oldest row wins, id breaks ties. The ambiguity question (send none?) is still an owner call.
3. Test gap (finding 4): the fake client now logs each query's `eq` filters. New test checks that `chapters`, `entities` and `entity_reference_images` each receive `story_id = storyId`. Correction to the earlier claim: before this, removing the story filter on the entities or images query did not fail a test; now it does.

## Files changed
- `apps/web/src/lib/engine/character-refs-loader.ts`
- `apps/web/src/lib/engine/character-refs.test.ts` (3 new tests: story filter on every query, 10 unsafe paths, row-order independence)

## Checks
- `npx vitest run src/lib/engine/character-refs.test.ts`: 18 passed.
- `npm run typecheck`: clean (no errors).
- `npm test`: `Test Files 1 failed | 229 passed (230)`, `Tests 1 failed | 2990 passed | 1 skipped (2992)`. The one failure is in another agent's file: `src/lib/engine/image-prompts.test.ts > fresh prompt proof issuance and single dispatch > allows only one of two concurrent dispatches of a fresh batch` (`expected "warn" to be called 1 times, but got 2 times`). Not touched by me.

## Follow-up (coordinator message)
- Root cause of the `image-prompts.test.ts` failure: my `.order('created_at').order('id')` on the entities query hit a fake with no `.order`, the loader threw and caught it, and logged a second `console.warn`. Fix: added a chainable `order() { return builder; }` to the fake in `image-prompts.test.ts`; the assertion is unchanged. `chapter-illustration.test.ts` and `chapter-illustration-refs.test.ts` do not need a change: the first mocks no entities or order path, the second uses its own fake that passed (all engine tests pass).
- Upload path check: real paths are `${storyId}/${entityId}/${crypto.randomUUID()}.${extension}` (`entity-images.ts:78`). The extension is the MIME subtype of the browser-supplied `file.type` (`image-actions.ts:19-22`, `'bin'` if empty), and I found no content-type validation in the upload action or `uploadEntityImage`. Normal png/jpeg/webp gives `uuid.png` etc., which matches `^[A-Za-z0-9._-]+$`. A subtype with other characters (for example `svg+xml`, or anything with a space or `+`) would write a path the loader now skips (that character just gets no reference; nothing breaks). Upload code not changed. Owner may want an upload allow-list (png/jpeg/webp) later.
- Final checks (from `apps/web`):
  - `npx vitest run src/lib/engine`: `Test Files 77 passed (77)`, `Tests 1148 passed (1148)`.
  - `npm run typecheck`: clean.
  - `npm test`: `Test Files 231 passed (231)`, `Tests 3007 passed | 1 skipped (3008)`.
- Extra file changed: `apps/web/src/lib/engine/image-prompts.test.ts` (one line). The earlier "1 failed" in this note is superseded.

## Skipped
- I did not run the new tests against the old code. By reading: the `..` cases pass the old `startsWith` check and would download; the order test would pick by arrival order; the filter test would fail if `.eq('story_id')` were removed.

## Open questions
- Owner: when two characters share a name, should both, either or neither send a reference?
