# Done: Review of Voice Lab chapter images fixes (2026-11-25)

Reviewer: Claude Opus. Author: Claude Sonnet (Builder). Brief: `handoffs/2026-11-25-reviewer-voice-lab-chapter-images-fixes.md`.
Read-only review. I wrote only this note.

## Verdict

**APPROVE**, with one low-to-medium fix-now follow-up (signed-URL churn) and two owner decisions. All 8 items fix their findings in the code. All three checks pass.

## Checks (real output)

`apps/web` `npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```

`apps/web` `npm test` (FAIL/summary lines filtered; no FAIL lines):
```
 Test Files  229 passed (229)
      Tests  2977 passed | 1 skipped (2978)
   Duration  12.29s
EXIT=0
```
The counts are higher than the Builder's note (228 files / 2970 tests), most likely because of the parallel character-refs work. Nothing failed there.

`experiments/voice-lab/web` `npx tsc --noEmit -p tsconfig.app.json`: no output, `EXIT=0`.

## Ranked findings

1. **Signed-URL churn makes images re-download and may flicker.** Low-medium, **fix-now** (small follow-up).
   - Every poll re-signs the URLs, and Supabase signed URLs carry a fresh token on each call. Signing is in `apps/web/src/app/stories/[storyId]/chapter-images-data.ts:67-90`; the poll is in `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:86-113`.
   - So the payload posted to the frame changes every 30 s with no end, and every 4 s while rows are queued.
   - The frame stores it without comparing: `experiments/voice-lab/web/src/App.tsx:83-87` calls `setSfImages` on every message. `ChapterPlayer.tsx:537-541` then rebuilds `sceneImg`, so the `<img src>` changes.
   - Result: the cinematic panel and an open viewer re-fetch the same image and may flicker.
   - Fix: keep each image's URL by image id until it is near expiry. Either the client keeps the old URL when the id and status are unchanged, or the server reuses the URL. Or sign only when the URL is about to expire.
2. **Batch merge window grew from 30 s to 180 s.** **owner-decision** (`batch_id`).
   - `apps/web/src/lib/engine/chapter-images-batch.ts` (`BATCH_GAP_MS`, `latestBatchRows` lines 65-73) chains rows by gap.
   - Legacy chapters (rows about 90 s apart) stay whole, and the test 0/90/185/300 s proves it.
   - Cost: a Regenerate, or a manual press shortly after the publish-time batch, that starts within 3 min of the previous batch's last row merges with it. The Voice Lab then shows both sets interleaved, with roughly double the image count spread over the beats.
   - Residual edge: a legacy render that failed slowly (gap over 180 s) still splits a legacy chapter, and `media-gateway` sets no explicit timeout.
   - Only a `batch_id` column fixes this cleanly. It would also remove the placeholder special case (finding 4).
3. **A slow but live render can show as failed early.** Low, **fix-now (optional) or accept**.
   - `STALE_QUEUED_MS = 15 min` is measured from `created_at`, and every row is inserted at queue time (`chapter-illustration.ts`). With 12 images, `RENDER_CONCURRENCY = 2` and slow renders (over about 150 s each), the last rows pass 15 min while still rendering.
   - They count as failed, the progress bar hides, and fast polling stops.
   - It corrects itself: the 30 s idle poll picks them up when they complete.
   - Fix if wanted: raise the cutoff to cover concurrency times the worst render time, or measure from a render start time. Otherwise document it.
4. **A whole-regenerate failure is invisible in the Voice Lab.** **owner-decision**.
   - The placeholder skip (`chapter-images-batch.ts:55`) is robust:
     - It matches a fixed literal (`FAILED_PLACEHOLDER_PROMPT`) and `status === 'failed'`.
     - Grep finds only one insert with that prompt (`illustration-actions.ts:67`), and it is the same string as before, so legacy placeholders are skipped too.
     - The "Image generation failed (N)." text in `media-gateway` goes in the `error` column, not the prompt.
     - A model-written prompt matching it exactly is implausible.
   - What it hides: in the Voice Lab, owner/GM see the earlier images with no sign that the Regenerate failed. The chapter card (`buildChapterImageViews`, unchanged) still shows the failure to owner/GM, so the failure is not lost.
5. **Two fetches at once on tab return, and fetches on every click back from the iframe.** Low, **fix-now (optional)**.
   - In `workspace.tsx:103-105`, `focus` and `visibilitychange` often both fire when the tab returns, which starts two ticks at once. Both fetch, both post, and both briefly set a timer; the extra timer collapses at the next tick because `tick` clears `timer` first.
   - Window `focus` also fires each time the user clicks from the iframe back to the parent page. That adds an image fetch next to the existing roster sync (`workspace.tsx:66-71`).
   - Responses can land out of order, so an older payload can overwrite a newer one for one cycle.
   - Fix: an in-flight guard (skip if a tick is running) plus a short debounce.
6. **Alt+Arrow is still blocked while the viewer is open.** Very low, **accept**.
   - `ChapterPlayer.tsx:878-902`: the capture listener does not stop the event when Ctrl, Meta or Alt is held, but `onKey` still calls preventDefault on ArrowLeft/ArrowRight even with Alt held. So browser Back via Alt+Left does nothing while the viewer is open.
   - Minor, and it predates this change.

## Answers to the brief's questions

1. **Each of the 8 items fixes its finding** (checked in the code):
   - (1) `ChapterPlayer.tsx:519` passes `max_per_chapter: max(sfImageCount,1)`. `placeImages` picks an evenly spread subset of the chosen beats; the beats are unique and ascending, and there are no duplicates when chosen >= count.
   - (2) Batches are chained by gap.
   - (3) The placeholder row is skipped.
   - (4) The worker catch marks the row failed (best effort, in its own try). Stale queued rows count as failed at read time.
   - (5) Tab returns `keepFocus` in both lightbox copies, and both components focus Close.
   - (6) Polling is 4 s while queued and 30 s idle, plus refresh on focus or visibility.
   - (7) Key stopping, Space to open and scroll lock with restore are in `ChapterPlayer.tsx`.
   - (8) Only the latest batch's complete rows are signed.
2. **Batch gap:** legacy chapters stay whole. The merge risk is real but bounded (finding 2). It is an owner decision on `batch_id`, not fix-now.
3. **Placeholder skip:** robust. It hides the whole-regenerate failure from the Voice Lab only; the chapter card still shows it (finding 4). Owner decision.
4. **Stale queued rows:**
   - Polling stops: `anyImageQueued` is false once every row is complete, failed or stale. Then only the 30 s idle poll runs, and it never stops while the section is active (needed to refresh URLs).
   - Yes, a slow live render can show as failed (finding 3). It corrects itself.
5. **Focus trap and key blocking:**
   - The trap is correct, because Close is the only focusable control in both viewers. Arrows and Escape are keys, not tab stops, so nothing is lost.
   - Escape still closes. In the Voice Lab it now closes only the viewer and no longer also leaves cinematic mode, because the capture listener stops the player's bubble listener. That is an improvement.
   - Arrows still move between images (wrapping) when there is more than one image.
   - Enter and Space on the focused Close button still work, because their default action is not blocked.
6. **Polling:**
   - Nothing leaks on unmount. Cleanup sets `cancelled`, clears the timer and removes both listeners. A fetch already in flight finishes but is not posted and does not reschedule.
   - Duplicate fetches do happen on tab return and on clicks back from the iframe (finding 5).
   - The bigger side effect is URL churn (finding 1).
7. **Visibility and privacy unchanged:**
   - `loadVoiceLabChapterImages` still calls `requireRole` for owner/GM.
   - `buildChapterImageViews` is unchanged: non-managers get complete rows only.
   - Signing is now narrower (latest batch, complete rows only).
8. **Tests (each one would fail without its fix, judged by reading the code):**
   - `chapter-images-batch.test.ts`:
     - 0/90/185/300 s stays one batch: fails under the old 30 s rule.
     - The placeholder is ignored: fails without the skip.
     - A stale queued row counts as failed and `anyImageQueued` is false: fails without the cutoff.
     - `latestBatchRows` returns only the latest paths: fails without the helper/narrowed signing.
   - `chapter-illustration.test.ts:318` "marks a row failed when the render throws before its own try block": without the catch update, the rows stay `queued`.
   - `lightbox.test.ts:23-24`: Tab returns `keepFocus`, for both copies.
   - `voice-lab-storyforge-images.test.ts:20` "spreads images across the chapter": the old first-N version fails it.
   - `voice-lab-render.test.ts:86`: `nextImagePollDelay`.
   - Untested: everything in React or the DOM (see the walk below).

## Manual walk checklist (owner)

- [ ] Voice Lab, chapter with images: open the viewer, press Tab and Shift+Tab many times. Focus stays on Close.
- [ ] In the viewer: the arrow keys move between images (and wrap); Escape closes the viewer only and the player stays in cinematic mode; Space does not play or pause the audio behind it.
- [ ] Focus an image with the keyboard and press Space, then Enter. Both open the viewer, and the page does not scroll on Space.
- [ ] While the viewer is open the page behind does not scroll; after closing, scrolling works again.
- [ ] The viewer covers the whole window (it is `position: fixed` inside `.cine-image`; check that no parent transform clips it).
- [ ] Leave the viewer open for over 60 s: does the image flicker or re-load every 30 s? (finding 1; DevTools Network shows repeated image fetches)
- [ ] Press Regenerate: the progress bar updates about every 4 s and hides when done; a long chapter's images spread across the whole chapter, not bunched at the start.
- [ ] Switch tabs and come back: the images refresh once (DevTools: watch for two `chapter-images` calls).
- [ ] Leave the Voice section: `chapter-images` requests stop.

## Skipped

No build, database, supabase or model calls (per the brief). The parallel character-refs work had no failing tests.
