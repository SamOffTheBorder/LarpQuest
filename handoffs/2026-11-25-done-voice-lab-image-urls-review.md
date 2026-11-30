# Done: Review of Voice Lab image URL churn and duplicate fetches (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-voice-lab-image-urls.md`.
Read-only review; only this note was written. No git, build, database or supabase commands.

## Verdict: REQUEST CHANGES (one small fix-now)

The design is sound and the pure helpers are correct and tested. One regression introduced by the in-flight guard needs a one-line fix before close (finding 1). Everything else is low or advisory.

## Ranked findings

1. **fix-now (medium): a hung image fetch now stops polling for good.** `workspace.tsx:96` fetches `chapter-images` with no timeout or abort signal. The guard (`voice-lab-render.ts:262-269`) skips every call while a job runs, and the next poll timer is only scheduled after the job settles (`workspace.tsx:108`). If that fetch hangs (dev server stalled, network half-open), every later timer, focus and visibilitychange tick is swallowed until the effect re-runs, and after an hour the frame's URLs expire with nothing to refresh them. Before the guard, a focus event would have started a new fetch. Fix: `signal: AbortSignal.timeout(15_000)` (or a cleanup-aborted controller combined with a timeout) on that fetch; the existing `catch` then schedules the idle retry. Aborting in cleanup would also stop the dead fetch on unmount (now harmless because of `cancelled`, but tidier).
2. **low, fix-now optional: kept URLs are keyed by image id only** (`voice-lab-render.ts:251-252`). If a complete row's object ever changed under the same id, the old signed URL (cached bytes, or an old path if the extension changed) would be shown for up to 50 min. Not reachable today: `chapter_images` rows are always inserted fresh (`chapter-illustration.ts:149`) and set to complete once (`:274`); nothing re-queues a complete row. Cheap hardening: also require the kept URL's path (URL without its query) to match the fresh one's path before keeping it.
3. **low: the kept map resets whenever `active` flips**, not only on an iframe remount. The effect at `workspace.tsx:86-120` depends on `active`; the iframe stays mounted while hidden, so each return to the Voice section gives every image one fresh URL and one re-download in the same frame. The done note calls the reset "per remount"; it is per effect run. Moving `kept` into a ref reset on `frameKey`/`storyId` would fix it. Owner-decision on whether it matters (one re-download per return).
4. **low: stale comment.** `voice-lab-render.ts:227` says the idle poll re-signs URLs so they never expire; true on the server, but the host now deliberately holds the old URL until 50 min. Worth one clause pointing at `IMAGE_URL_KEEP_MS`. Also note the coupling: `since` is the time the host first saw a URL, which equals signing time only because the server signs per request. If the coming `batch_id` job caches signed URLs server-side, this 50 min window would overstate freshness.
5. **low: test 3 name over-claims.** "drops images that left the payload" actually tests a complete-to-queued flip; the removal path is covered only implicitly (the next map starts empty). Add a case where the image id is absent from the second payload.

## Answers to the questions

1. **URL keeping.** A kept URL is replaced on the first poll at or after 50 min from first sight (`<` at line 252, boundary tested). Background tabs keep polling under browser throttling (at least about once a minute), so 10 min of headroom is ample. A frozen or sleeping tab fires `visibilitychange`/`focus` on return, which ticks at once and replaces any URL over 50 min. Already-decoded `img` elements are not re-fetched, so an expired URL only matters for an `img` newly mounted in the tiny window before that tick, or if polls keep failing past 60 min (same as before this change). Except for finding 1, nothing can block replacement. Stale storage object under the same id: not reachable today (finding 2). Remount: the kept map is local to the effect run, so a new iframe, a story change or an `active` flip starts empty (finding 3).
2. **Frame equality.** `App.tsx:87` keeps the previous `sfImages` object when the JSON matches, so `sfChapter` identity holds and the `ChapterPlayer.tsx:537-541` effect does not re-run `setSceneImg`. It cannot drop a real change: any differing status, url, order, done, total or failed changes the string. Key order comes from the frame's own parser, so it is deterministic; a different order could only cause an extra render, never a missed change. Side note: the compare is over the whole map, so progress in one chapter gives every chapter a new identity, but the img `src` strings stay the same, so there is no network re-fetch.
3. **In-flight guard.** Releases on throw (`finally`, tested). On unmount the in-flight fetch is not aborted but finishes into `cancelled` checks: no post, no new timer. A focus event during a normal in-flight fetch is skipped, but that fetch was started moments earlier and its result is posted, so the user gets fresh data. The one bad case is a hung fetch (finding 1). A fresh guard per effect run means an old and a new fetch can overlap across a re-run; harmless.
4. **Do the tests fail without the fixes?** Checked by reading (the helpers did not exist before, so the tests trivially fail on old code; mutation reasoning below). Removing the keep logic fails test 1; dropping the age check fails test 1 or 2, and `<=` instead of `<` fails test 2; seeding `next` from `kept` fails test 3; moving `running = false` out of `finally` fails the throw test; removing the `running` check fails the concurrency test. The frame JSON compare and the React wiring have no tests, as the done note says.
5. **Leaks.** The cleanup clears the timer and removes both listeners; `kept` and `guard` are closure locals and are collected with the effect. The only leftover is the un-aborted fetch (finding 1).
6. **Visibility.** Unchanged. `api/stories/[storyId]/voice-lab/chapter-images/route.ts` still calls `requireRole(storyId, user.id, ['owner', 'gm'])` and returns 404 otherwise; the diff does not touch it or the server loader.

Stale cutoff (finding 3 of the earlier review): the Builder's reason for skipping it is correct; rows have only `created_at` (`chapter-images-data.ts:72,115`).

## Checks (real output)

`apps/web` `npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT 0
```
`experiments/voice-lab/web` `npx tsc --noEmit -p tsconfig.app.json`: no output, `EXIT 0`.

`apps/web` `npm test` (grep of FAIL/summary lines):
```
 FAIL  src/lib/engine/image-prompts.test.ts > fresh prompt proof issuance and single dispatch > allows only one of two concurrent dispatches of a fresh batch
 Test Files  1 failed | 229 passed (230)
      Tests  1 failed | 2990 passed | 1 skipped (2992)
EXIT 1
```
The failure reproduces when run alone (`AssertionError: expected "warn" to be called 1 times, but got 2 times`). It is in `image-prompts.test.ts`, outside this change (the file count went from 229 to 230 since the Builder's run, so another agent's work is in the tree). `src/lib/voice-lab-render.test.ts` passes in full. Judged this change on its own diff; the Manager should route the `image-prompts` failure to its owner.

## Manual check still open

As in the Builder's note: viewer open over 60 s shows no repeat image downloads; tab switch gives one `chapter-images` call; the URL swaps once at about 50 min. After the fix for finding 1, also check that throttling the network to offline and back resumes polling.
