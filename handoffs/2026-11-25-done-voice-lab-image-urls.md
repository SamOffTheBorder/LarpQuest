# Done: Voice Lab image URL churn and duplicate fetches (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-voice-lab-image-urls.md`.

## What was done

1. **Signed-URL churn (finding 1), host side.** `keepStableImageUrls(kept, payload, nowMs)` in `apps/web/src/lib/voice-lab-render.ts` keeps each complete image's first-seen URL (by image id) until it is 50 min old (`IMAGE_URL_KEEP_MS`, 10 min before the 1 h expiry), then takes the fresh one. Images that leave the payload or are not complete are dropped from the kept map. `voice-lab/workspace.tsx` parses each poll response, runs it through this, and posts the stabilised payload. The server (`chapter-images-data.ts`) is untouched, so the coming `batch_id` job has no conflict.
   Frame: `experiments/voice-lab/web/src/App.tsx` now keeps the previous `sfImages` state object when the incoming payload is deeply equal (JSON compare), so no re-render and no `img` src change for an unchanged image.
2. **Duplicate fetches (finding 5).** `createInFlightGuard()` in `voice-lab-render.ts`; the `tick` in `workspace.tsx` runs through it, so focus, visibilitychange and the timer arriving together start one fetch. The guard releases on throw.
3. **Stale cutoff (finding 3): not done.** Rows carry no render-start timestamp (only `created_at`, set at queue time), so there is nothing simple to measure from. Left as is; it self-corrects on the 30 s idle poll.

## Files changed

- `apps/web/src/lib/voice-lab-render.ts`
- `apps/web/src/lib/voice-lab-render.test.ts` (5 new tests)
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx`
- `experiments/voice-lab/web/src/App.tsx`

## Tests (each fails without its fix)

- keeps the first URL across re-signed polls; takes the fresh URL at 50 min; drops left or non-complete images.
- guard: three simultaneous calls run the job once; next call works after it settles; releases on throw.
- Not unit-tested: the frame's JSON-equality guard and the React wiring (no frame test setup).

## Checks (real output)

`apps/web` `npm run typecheck`: `tsc --noEmit`, EXIT 0, no errors.
`apps/web` full vitest run (FAIL lines filtered, none):
```
 Test Files  229 passed (229)
      Tests  2982 passed | 1 skipped (2983)
```
`experiments/voice-lab/web` `npx tsc --noEmit -p tsconfig.app.json`: no output, EXIT 0.

## Manual check remaining

Voice Lab with the viewer open for over 60 s: DevTools Network should show no repeat image fetches every 30 s. Switch tabs and return: one `chapter-images` call, not two. After about 50 min the URL swaps once.

## Open questions

None. Note the host's kept map is per effect run, so a theme/font remount (new iframe) restarts it; that is intended.

## Round 2 (review fixes)

1. Chapter-images fetch now has `signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)])`; the effect cleanup calls `controller.abort()`. A hung fetch rejects into the existing catch, so the guard frees and the idle retry is scheduled. New test: guard frees after an aborted (rejected) job.
2. Kept URL is used only if its path without the query matches the fresh URL's path. Test: same id, changed path takes the fresh URL.
3. Kept map moved to `keptRef`, keyed by `storyId:frameKey`; it resets only when that key changes, not on `active` flips.
4. Fixed the stale `nextImagePollDelay` comment; added a comment that the 50 min window assumes the server signs on every request.
5. Test 3 renamed to "stops keeping a URL once the image is no longer complete"; new test that an image absent from the second payload is dropped from the kept map.

Checks: `apps/web` `npm run typecheck` EXIT 0 (no errors). `npm test`: Test Files 231 passed (231), Tests 3010 passed | 1 skipped, no FAIL lines (image-prompts passed this run). `experiments/voice-lab/web` `npx tsc --noEmit -p tsconfig.app.json`: no output, EXIT 0.
Manual: throttle network offline and back; polling should resume.
