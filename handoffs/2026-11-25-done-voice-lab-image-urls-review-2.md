# Done: Review 2 of Voice Lab image URL churn fixes (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet (round 2). Brief: `handoffs/2026-11-25-reviewer-voice-lab-image-urls.md`; first review: `handoffs/2026-11-25-done-voice-lab-image-urls-review.md`.
Read-only review; only this note was written. No build, database or supabase commands.

## Verdict: APPROVE

All five earlier findings are fixed correctly. One new low-severity compatibility gap (finding 1) is worth a one-line follow-up but does not block close for a localhost, owner-only tool.

## Ranked findings

1. **low, fix-now (cheap follow-up): `AbortSignal.any` is newer than the app's declared browser targets.** `workspace.tsx:101`. Next 16's default targets (`node_modules/next/dist/docs/03-architecture/supported-browsers.md:19`) are chrome 111, edge 111, firefox 111, safari 16.4. `AbortSignal.any` shipped in Chrome 116, Firefox 124 and Safari 17.4, and Next does not polyfill it. On an older supported browser the call throws a TypeError inside the `try`, the `catch` swallows it and schedules the 30 s retry, so the fetch never runs and images never appear, silently. `AbortSignal.timeout` (Chrome 103, Firefox 100, Safari 16) is fine. The owner's current Chrome is unaffected. Fix: `const signal = typeof AbortSignal.any === 'function' ? AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) : controller.signal;` (or a `setTimeout(() => controller.abort(), 15_000)` cleared in `finally`, which needs neither API). TS: `lib: ["dom", ...]` with TypeScript 5 declares `any` (`lib.dom.d.ts:2787`), so typecheck passes either way.
2. **low, advisory: the new abort test does not test the round 2 fix.** `voice-lab-render.test.ts` "frees up after an aborted job rejects" passes on the round 1 code; it is the same `finally` path as "releases the guard when the job throws". The real fix (signal wiring in `workspace.tsx`) has no test, as before (no React test setup for this component). Likewise "drops an image that left the payload" passes on round 1 code; it was asked for as coverage, so that is fine. The path test does fail without its fix (see Q3).
3. **very low, advisory: `keptRef.current.map = stable.kept` has no `cancelled` check** (`workspace.tsx:106`). Not reachable in practice: cleanup aborts the signal, which rejects a pending `fetch` or `response.json()`, and once `json()` has resolved the rest of the block runs synchronously in a microtask that cannot interleave with a React commit. Even if it did run, an old story's entries would be keyed by ids absent from the new story and dropped on the next poll. Moving the write inside `if (!cancelled)` would make it obviously safe; optional.

## Answers to the questions

1. **Earlier findings.**
   - *Timeout and abort (old finding 1):* correct. The fetch signal combines the effect's controller with a 15 s timeout and covers the body read too. A hung or timed-out fetch rejects into the `catch`, the guard's `finally` frees it, and since `cancelled` is false the idle timer is scheduled (`workspace.tsx:110`), so polling resumes. On cleanup, `controller.abort()` rejects the in-flight request; `cancelled` is already true, so no post and no new timer. Each effect run has its own guard, so the aborted old run cannot block the new one.
   - *Path match (old finding 2):* correct. `urlPath` strips the query (`voice-lab-render.ts:244`) and the kept URL is used only when both paths match (`:254`), so a moved object (new path or extension) takes the fresh URL at once. Supabase signed URLs carry the token only in the query, so a re-sign of the same object still keeps. The remaining hole (same path, content overwritten in place) is unreachable today, as noted in review 1.
   - *Kept map ref (old finding 3):* correct. `keptRef` is keyed `storyId:frameKey` (`workspace.tsx:92-93`); the key check runs at the start of each effect run, so a story or theme/font change gets a fresh map, while an `active` flip re-runs the effect with the same key and keeps the map. No stale map crosses stories: the key differs, so the map is replaced before the first fetch of the new run (and see finding 3).
   - *Comments (old finding 4) and test name/coverage (old finding 5):* done. The two stacked `/** */` comments above `IMAGE_URL_KEEP_MS` (`voice-lab-render.ts:232-233`) read a little oddly but are accurate.
2. **`AbortSignal.any` / `timeout` support.** TS lib: yes, typecheck passes. Browsers: see finding 1 (`any` needs Chrome 116 / Firefox 124 / Safari 17.4, newer than the declared targets). Unmount: the component calls no `setState` in this effect, so an abort cannot cause a state update after unmount; the `AbortError`/`TimeoutError` rejection is swallowed by the `catch`, so nothing is logged to the console (DevTools Network shows the request as canceled, which is expected).
3. **Do the new tests fail without their fixes?** Checked by reading. "takes the fresh URL when the path changed under the same id": without the path check, the kept `a.png?t=1` (age 1000 ms) would be returned, so the assertion on `a.webp?t=2` fails. Yes. "drops an image that left the payload" and "frees up after an aborted job rejects" pass on round 1 code (finding 2); they are coverage, not regression tests for round 2 changes.
4. **New problems.** Only finding 1 (and the very low finding 3). The frame side (`experiments/voice-lab/web/src/App.tsx:87`, git-ignored) is unchanged from round 1.

## Checks (real output)

`apps/web` `npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT 0
```
`apps/web` `npm test` (FAIL/summary lines):
```
 Test Files  232 passed (232)
      Tests  3021 passed | 1 skipped (3022)
EXIT 0
```
No FAIL lines; the `image-prompts` failure seen in review 1 did not reproduce. File count is 232 (Builder saw 231), so other agents' work is in the tree.

`experiments/voice-lab/web` `npx tsc --noEmit -p tsconfig.app.json`: no output, `EXIT 0`.

## Manual check still open

Viewer open over 60 s: no repeat image downloads. Tab switch: one `chapter-images` call. Network offline then back: polling resumes within about 30 s. Hide and show the Voice section: no image re-download.
