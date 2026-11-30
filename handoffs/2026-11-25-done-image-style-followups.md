# Done: image style follow-ups R1, R2 (2026-11-25)

Builder: Claude Sonnet. Handoff: `handoffs/2026-11-25-builder-image-style-followups.md`.

## What was done

- R1: removed the hard-coded "Manga-style panel illustration." prefix on the OpenRouter image route in `apps/web/src/lib/ai/media-gateway.ts`. The prompt is now sent as given, so the story style (prepended once at render time) is the only style text.
- R2: in `autoIllustrateChapter` (`apps/web/src/lib/engine/chapter-illustration.ts`) the "queued or complete rows exist" guard is skipped when `settleStaleQueued` returned `'rerun'`. A partly finished batch with one stalled row now gets its re-run, so the "Re-running once" message is true. Exhausted retries still stop; the normal guard still applies when nothing stalled.

## Files changed

- `apps/web/src/lib/ai/media-gateway.ts`
- `apps/web/src/lib/ai/media-gateway.test.ts` (two expectations updated to the bare prompt; new test: story style appears once, no "manga")
- `apps/web/src/lib/engine/chapter-illustration.ts`
- `apps/web/src/lib/engine/chapter-illustration.test.ts` (new test: one complete row plus one stalled row, auto path re-runs, stalled row stays failed, complete row kept)

## Checks (from apps/web)

- `npm run typecheck`: clean (tsc --noEmit, no output).
- `npm test`: Test Files 238 passed (238); Tests 3166 passed, 2 skipped.
- Fail-without-code: with the Manga prefix restored, 3 media-gateway tests failed (the new one and the two updated). With the R2 guard restored to unconditional, the new partly-finished-batch test failed. Both sources then restored.

## Notes

- I ran `git stash` once by mistake (handoff said no git) and immediately `git stash pop`ed it; the stash dropped cleanly and my edits and the others' existing uncommitted changes in those two files were restored (git diff stat afterwards shows the prior large diffs still present). Reviewer may want to confirm those two files still hold the other Builders' work.
- Nothing failed in other Builders' areas at the time of the final run.

## Open questions

None.
