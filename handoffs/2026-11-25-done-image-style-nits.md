# Done note: image style follow-up nits (2026-11-25)

Builder: Claude Haiku. Handoff: handoffs/2026-11-25-builder-image-style-nits.md
Reviewer afterwards: Claude Sonnet.

## What was done

1. **F2.** `apps/web/src/lib/engine/chapter-illustration.test.ts`, test "re-runs once when a partly finished batch has one stalled row beside a complete one". The weak assertions (`calls.length > 0`, `size > 2`) are replaced with an assertion that every row inserted by the re-run carries `RETRY_MARKER`. To make that checkable, the test's hoisted `state` gained `imageInsertErrors` (filled by the `chapter_images` insert mock, cleared in `beforeEach`).
   - Not added: an explicit "second stall ends exhausted" case. The brief said "so a second stall ends as exhausted"; the existing test "marks a stale row of an already-retried batch failed and does not re-run" already covers that path, so nothing new was added.
2. **F5.** `apps/web/src/lib/ai/media-gateway.ts` line 155 doc comment: "manga-style panel image" changed to "illustration image". `generateVideo` not touched.

## Files changed

- apps/web/src/lib/engine/chapter-illustration.test.ts
- apps/web/src/lib/ai/media-gateway.ts
- handoffs/2026-11-25-done-image-style-nits.md (this note)

## Checks run

`apps/web`: `npx vitest run chapter-illustration media-gateway`

```
 Test Files  3 passed (3)
      Tests  72 passed (72)
   Start at  02:14:36
   Duration  392ms
```

`apps/web`: `npm run typecheck` (`tsc --noEmit`): no output after the script header, no errors reported.

A first run of the F2 assertion on `row.error` failed because `chapter-illustration.ts:432` clears `error` to null on completion, so the marker is only visible at insert time. The assertion was moved to the insert capture, which is why the final run passes.

## Failed or skipped

- Nothing failed in the final run.
- Skipped per rules: no build, no database or supabase commands, no `.env` reads, no git, no dependency changes, no campaign folders.
- Not done: the explicit second-stall test (see above).

## Open questions for the owner

- None from this scope. F1 and the video prompt remain untouched as instructed.
