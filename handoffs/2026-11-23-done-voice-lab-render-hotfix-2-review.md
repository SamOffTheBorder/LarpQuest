# Review: Voice Lab persistent-host hotfix, round 2

- Reviewer: Claude Opus (subagent); author: Claude Sonnet
- Date: 2026-11-23
- Scope: read-only review of round 2. The only file written is this note. No processes were started or killed, no `.env*` files were read, no database commands were run, no git writes were made and no build was run.

## Verdict: REQUEST CHANGES

Items 3 to 7 pass, but item 1 (the HIGH item) is only partly fixed. When a chapter is already loaded and the user returns while the next render is still `queued` or `running`, the refresh check returns early and never polls. The player stays on the old chapter until another refresh happens, so this common case (every render after the first) regresses from the old remount-and-poll behaviour. The other fixes are sound. Finding 1 is one targeted change; finding 2 is a small guard.

## Item-by-item

| # | Item | Result |
|---|---|---|
| 1 | HIGH: stale render on return, including the queued/running race | **Partly fixed.** It works when the chapter is the same job, when the render has completed, when the player is empty with no paste (`reloadNonce` starts the main load, which polls), and when it is loading or waiting (the loop is already following the render). It fails when a previous chapter is loaded and the new render is queued or running. See finding 1. |
| 2 | No data loss; localStorage-restored segments edge | **Mostly safe.** The same job is a no-op. Paste over a StoryForge render becomes an offer ("Load it" bar), never a forced replace. The edge case: restored segments have `segmentsSource = null`, so a restored paste counts as not pasted. Rated **LOW-MEDIUM**, see finding 2. |
| 3 | No message loop | **Pass.** Refresh never triggers a ready message, because ready is posted only when the App message effect mounts (`App.tsx:73-95`). `createReadyRefreshGate` allows at most one refresh per iframe load (`workspace.tsx:73,79`). Pause triggers no reply. `runningRef` blocks overlapping syncs (`workspace.tsx:28`). The first open does not double-sync: `wasActiveRef` starts at `active`, so the transition effect skips the mount (`workspace.tsx:55-59`). |
| 4 | Pause message | **Pass, with a LOW gap.** The sender returns false when there is no target or when the origin is empty or `*` (`voice-lab-render.ts:150-158`). The receiver checks `parentOrigin`, `source === window.parent` and `storyId` (`App.tsx:73-95`). It pauses page `<audio>` elements and bumps `pauseSeq`, and ChapterPlayer pauses when a session is playing. The gap is between segments, see finding 4. |
| 5 | `loading.tsx` returns null | **Pass, checked against the docs.** `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/loading.md` says a segment's `loading.js` "will automatically wrap the `page.js` file and any children below in a `<Suspense>` boundary" nested inside that segment's layout, so the closest boundary for `/voice-lab` is `voice-lab/loading.tsx`. Returning null therefore suppresses the `max-w-4xl` skeleton in `[storyId]/loading.tsx`. The host is rendered by `[storyId]/layout.tsx:69-70`, which is outside both boundaries, so it is not affected. There is no effect on the role gate in `voice-lab/page.tsx`. A non-member still gets the page's own result after the stream resolves. The layout already decides whether to render the host for owner/GM. Dev-mode note: the docs say automatic prefetch runs only in production (`link.md:298`, `prefetching.md:64`). In `next dev` the old page therefore stays on screen until the response streams, and then the null fallback applies. The parent skeleton is still not shown. |
| 6 | Full screen resets | **Pass.** The render-phase `if (!active && fullScreenRequested) setFullScreen(false)` (`workspace.tsx:25`) is a guarded setState during render. React allows this and it converges in one pass. |
| 7 | Roster fix intact | **Pass.** The mount `run()` (`:51`) and each return (`:62`) sync and then post a refresh on `ok`. A return also posts a refresh on `failed` (`:63`). The ready gate re-posts a refresh when the sync finished before the frame was ready (`:79`). The focus listener only runs while active (`:66-71`). |

## Findings (ranked)

1. **HIGH, fix-now: `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx:1494-1495`.**
   - **What happens:** in `if (load === "loaded" || segsNow) { if (!ready || key === loadedKey.current) return; ... }`, a new render that is not yet ready (status `queued` or `running`) returns with no follow-up. This is the normal state just after the user clicks Render in StoryForge and opens Voice. The sidecar records the chapter as `queued` at enqueue time (`tts-service/main.py:1298-1308`).
   - **Effect:** the old chapter stays on screen and the new one is never offered until the next refresh. That needs leaving and returning, window focus, or a roster sync.
   - **Root cause:** before the persistent host, every visit remounted ChapterPlayer, and the main load (`:1522-1562`) polled every 1500 ms until the render completed. The refresh effect replaced that remount, but it does a single check and does not poll.
   - **Fix:**
     - When the key differs and the status is `queued` or `running`, keep re-checking on a timer, around 1500 ms to match the main load. Then apply the chapter, or `setPendingChapter` when there is a paste.
     - Cancel the timer on unmount, on the next `refreshSeq`, and on a terminal status (completed, failed, or 404). Optionally pause it while hidden: pause already arrives through `pauseSeq`.
     - Optionally show a small "New render in progress" hint over the loaded chapter.
   - **Test:** load chapter A, start a render of B, return to Voice while B is running, wait without focusing the window. B should be applied, or offered when there is a paste, once it completes.
2. **LOW-MEDIUM, fix-now: `ChapterPlayer.tsx:1492` (with the restore at `:303-307` and the persist at `:694-706`).**
   - **What happens:** `hasPaste = segsNow ? segmentsSource.current === "paste" : ...`. `segmentsSource` lives in a ref and is not persisted, so segments restored from localStorage after a reload or theme/font remount have source `null`. They count as not pasted.
   - **Effect:** in most states this is harmless. But if the restored state is `empty` or `error` (for example the sidecar restarted and lost `_storyforge_chapters`, then a new render arrives), a pasted chapter is replaced silently instead of being offered, and the replacement is persisted over it.
   - **Fix:** either treat anything not proven to be a StoryForge render as user content (`segmentsSource.current !== "storyforge"`), or persist `segmentsSource` with the segments.
3. **INFO, owner-decision: `ChapterPlayer.tsx:1451-1476` (`applyChapter`) and the main load at `:1522-1562`.**
   - **What happens:** speaker fixes made on a StoryForge render are already lost on every page reload or theme/font remount. The mount load calls `applyChapter`, which resets `assign` to defaults even for the same `chapter_id:job_id`.
   - **Context:** this is pre-existing and not caused by this change. Round 2 actually improves it, because returning to Voice no longer remounts.
   - **Owner decision:** whether to persist per-job speaker fixes keyed by `loadedKey`.
4. **LOW, fix-now or defer: `ChapterPlayer.tsx:1518` with `pause()` at `:1749-1757` and the loop at `:1601-1740`.**
   - **What happens:** pause only acts when `sessionRef.current` is set and the status is `playing`. If the host hides the frame while the loop is between segments (`await loadSegment`, or `sessionRef` not yet set), the `<audio>` sweep in `App.tsx` finds nothing playing and the loop starts the next clip while hidden.
   - **Also affected:** `LinePlayer.tsx:87` uses a detached `new Audio()`, which `querySelectorAll("audio")` does not see.
   - **Fix:** a `hiddenRef` or "pause requested" flag that the loop checks before starting each clip. Track LinePlayer's audio element, or listen for the pause message there.
5. **INFO: `workspace.tsx:62-63`.**
   - **What happens:** when the return `run()` gets `'skipped'` (a focus- or mount-triggered run is still in flight), it relies on that run. If the in-flight run then fails, no refresh is posted for the return.
   - **Effect:** rare, and the next focus or return recovers.
   - **Fix (optional):** treat `'skipped'` like `'failed'` and post a refresh, or have the in-flight run post on failure while active.

Confirmed OK (no action): the strict origin, source and `storyId` checks on both sides, with no `*` target; no double sync on first open; same-job and paste cases preserved; StrictMode double-mount in `main.tsx` does not duplicate ready (the gate tolerates it); `DEFAULT_VOICE_LAB_RENDER_MODE = 'manual'` from the parallel job does not conflict.

## Checks run (real output)

From `apps/web`: `npx vitest run src/lib/voice-lab-messages.test.ts src/lib/voice-lab-render.test.ts src/lib/voice-lab`

```
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  6 passed (6)
      Tests  62 passed (62)
   Start at  21:24:17
   Duration  316ms (transform 210ms, setup 0ms, import 581ms, tests 70ms, environment 0ms)

vitest exit=0
```

From `apps/web`: `npm run typecheck`

```
> web@0.1.0 typecheck
> tsc --noEmit

typecheck exit=0
```

From `experiments/voice-lab/web`: `npx tsc -b; echo exit=$?`

```
exit=0
```

Coverage gap: no automated test covers ChapterPlayer's refresh or pause effects, which is where findings 1, 2 and 4 live. The checks above confirm only that the types are correct and that the message helpers work.

## Skipped

- No live walk-through in the browser. The owner is using the dev server, and the brief does not allow starting processes.
