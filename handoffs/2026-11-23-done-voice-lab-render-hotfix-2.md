# Done: Voice Lab render hotfix round 2 (Builder)

## 1. HIGH: stale chapter after returning to Voice
Root cause: the persistent iframe only synced and reloaded the chapter on mount and window focus. Becoming active again triggered nothing, and the iframe's refresh handler re-fetched only the roster.

Changes:
- `workspace.tsx`: `run()` now returns `ok | failed | skipped`. A new effect tracks the previous `active` (ref). On false to true it calls `run()` (still overlap-guarded; it posts the refresh itself on success), and posts a refresh if the sync failed. The ready gate is untouched, so a refresh never causes a ready message. No iframe key change.
- `App.tsx` (refresh handler): after `refresh()` it bumps `chapterRefresh`, passed to `ChapterPlayer` as `refreshSeq`. The origin, `window.parent` and story id checks are unchanged (the story id check now runs before the type dispatch).
- `ChapterPlayer.tsx`: the load-apply code is extracted into `applyChapter`. A new effect on `refreshSeq` (ignored at 0) fetches the latest chapter and:
  - same `chapter_id:job_id` and loaded: does nothing, so playback, speaker fixes and drafts are kept;
  - loading or waiting: does nothing (the poll loop is following it);
  - loaded and a newer completed job: replaces it, or sets `pendingChapter` if the open segments came from the user's paste (`segmentsSource`, set in `parse`);
  - empty or error: re-runs the main load (`reloadNonce` is now an effect dep), unless the user has a typed paste draft, in which case the chapter is offered;
  - a failed check never changes the screen.
- UI: when `pendingChapter` is set, a small bar shows "A new StoryForge render is available" with a "Load it" button. The paste box change from the other builder is untouched.

## 2. MEDIUM: skeleton above the host
New `voice-lab/loading.tsx` returning null. Next 16 docs (`03-api-reference/03-file-conventions/loading.md`): a `loading.js` in a segment wraps that segment's page in its own Suspense boundary, so the nearest fallback is the empty one and the parent skeleton does not show. The docs do not describe this as an explicit "opt out", it follows from the nesting.

## 3. LOW: full screen returning
`workspace.tsx`: render-phase `if (!active && fullScreenRequested) setFullScreen(false)`. This avoids a new set-state-in-effect lint error.

## 4. Info: pause on hide
Done. `voice-lab-render.ts` gets `VOICE_LAB_PAUSE_MESSAGE` and `postVoiceLabPause` (exact origin, never `*`), with a unit test. The workspace posts it when `active` goes false. In `App.tsx` the same strict checks apply. The handler pauses all `<audio>` elements in the document and bumps `pauseSeq`, so `ChapterPlayer` calls its own `pause()` if it is playing (its audio element is detached, and this keeps its UI state right).

## Checks
From `apps/web`, `npx vitest run src/lib/voice-lab-messages.test.ts src/lib/voice-lab-render.test.ts src/lib/voice-lab`:
```
 Test Files  6 passed (6)
      Tests  62 passed (62)
```
`npm run typecheck`: `tsc --noEmit`, no errors.
From `experiments/voice-lab/web`, `npx tsc -b`: no output (clean). I did not capture its exit code separately.

## Not verified
- No browser. The whole refresh flow, the pending-render bar, the null `loading.tsx` effect and the pause behaviour are untested live.
- Tests were added only for `postVoiceLabPause`. The `ChapterPlayer` decision logic is inline in the component (the experiments app has no test setup in scope).
- Edge: segments restored from localStorage at mount have no recorded source, so they count as "not pasted" and a newer render replaces them.
- `voice-lab-host.tsx` needed no change. The existing set-state-in-effect lint errors in `workspace.tsx` remain, and I did not run lint.
