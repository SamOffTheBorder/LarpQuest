# Review: Voice Lab roster fix, round 3

**Reviewer:** Claude Opus (subagent; the author was Claude Sonnet)  **Date:** 2026-11-23
**Scope:** static review of round 3 plus the three requested checks. Read-only apart from this note. No processes started or stopped, no DB commands, no git writes (only a read-only `git show HEAD:...`), no `.env*` read.

## Verdict: APPROVE

Round 2's fix-now is resolved. The status resets to Waiting on a remount, and the 8 s timer re-arms for the new frame. The snapshot fetch is now bounded. Rounds 1 and 2 did not regress. One new lint error on the reset line (finding 1) is not blocking: lint is not a required check here and is not run in CI. It is listed as an owner-decision.

## Findings

### 1. Owner-decision (low): new `react-hooks/set-state-in-effect` lint error on the reset line
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:53`. `setFrame('waiting')` in the effect body is flagged as an error by the project's eslint config. The behaviour is correct (see confirmation 2). The cost is one extra render on a theme or font change. On the first mount it is a same-value update, which React skips.
- The same rule already fails at `workspace.tsx:45` (`useEffect(() => { void run(); }, [run])`). That line was already there at HEAD, so it is not a round-3 regression.
- Lint is not part of the required checks (CLAUDE.md lists test, typecheck and build). `.github` has no lint step. Next 16's `next build` does not lint. So neither error blocks anything.
- If the owner wants the file lint-clean: derive the status instead of resetting it. For example, store `readyFor: string | null` (the `frameKey` that reported ready) and an error key in the same way, then compute `frame` during render as `readyFor === frameKey ? 'ready' : ...`. Another option is to move the status and listener into a child component keyed by `frameKey`. Either way the reset goes away. Line 45 would need its own suppression or a restructure.

### 2. Info: a body-read timeout surfaces a raw message
- `apps/web/src/lib/voice-lab-render.ts:55,60`. `AbortSignal.timeout(8_000)` also covers reading the response body. If the timeout fires after the headers arrive but during `snapshotResponse.json()` (line 60, which is outside the try), the browser's `TimeoutError` DOMException reaches `run()`'s catch. The user then sees the browser's text ("signal timed out") instead of the friendly message. The path is still the existing error path (Failed, guard cleared), so it is not a correctness problem. The friendly message on line 57 also names "Voice Lab" when the stalled service is actually the Next server. That wording predates round 3.

## Confirmations requested in the brief

**1. Remount: Waiting, then Ready only from the new frame's checked message, or Unavailable after 8 s. Confirmed.**
- A theme or font change gives `frameKey` a new value. The iframe remounts (`key={frameKey}`, line 110). The message effect (lines 51-62, deps `[storyId, frameKey]`) cleans up the old listener, creates a new gate, calls `setFrame('waiting')` and attaches a new listener.
- In that same flush, the timer effect (lines 63-67) sees the stale `frame` value. If that is `'ready'` or `'error'` it returns early, and the cleanup of its previous run did nothing. On the re-render with `frame === 'waiting'` it arms a fresh 8 s timer.
- `'ready'` is set only on line 56, after `isVoiceLabReadyMessage` passes. That check requires `source === iframeRef.current?.contentWindow`, which by then is the new frame's window. A late message from the old, detached frame fails the source check.

**2. First mount: the reset cannot wipe a Ready that has already arrived. Confirmed, in normal and strict mode.**
- `'ready'` can only be set by the listener that this same effect attaches. Before that effect runs there is no listener, so a Ready cannot exist yet. On the first mount the reset is a same-value no-op.
- Strict mode in dev runs mount, cleanup, mount for all passive effects synchronously in one flush. No `message` event task can run between those steps. The second run's `setFrame('waiting')` therefore runs before any listener could have handled a message, and the second listener is attached before the frame can deliver one.
- The only theoretical loss is a ready posted before the listener exists, meaning the cross-origin iframe loads and runs its effect before React flushes passive effects. That window existed before round 3 and is not widened by it. Round 3 only adds a state reset at the same point where the listener is attached. A false Unavailable from the reset is not possible.
- A reload caused by prefs hydration (if `useAppearance` moves from defaults to stored prefs after mount) is just a remount, handled as in item 1.

**3. A re-sync does not reset the status. Confirmed.** `run()` (lines 23-43) never calls `setFrame` (comment at line 26), and the message effect does not depend on `run`, `sync` or `health`. Focus re-syncs and "Sync roster" leave the frame status alone.

**4. Timer effect deps `[frame, frameKey]` are correct, with no leak. Confirmed.**
- Waiting to Waiting on a remount (the old frame never got ready): `frame` does not change, but `frameKey` does. The cleanup clears the old timer and a new full 8 s timer arms. Without `frameKey` in the deps, the old timer would fire early for the new frame, so the dep is needed.
- Waiting to Ready, or Waiting to Error: the cleanup clears the pending timer. Every run that arms a timer returns a cleanup that clears it. Runs that return early arm nothing. Unmounting clears it. No leak.
- The functional updater (`current === 'waiting' ? 'error' : current`) also prevents a stale timer from overwriting a Ready.

**5. The snapshot fetch timeout lands in the existing error path. Confirmed** (see finding 2 for the body-read edge). The timeout rejects the `fetch` at `voice-lab-render.ts:55`, the catch at 56-58 rethrows the friendly error, and then `run()`'s catch sets the error, Offline (unless the sidecar was already Ready) and Failed. `finally` clears `runningRef`. Round 2's finding 2 (an unbounded in-flight guard) is closed.

**6. No regressions from rounds 1 and 2. Confirmed.**
- No message loop. The parent posts a refresh only from `run()` after a successful sync (line 35) or from a ready that passes the gate (line 58). The gate allows at most one per effect run, and the frame does not announce on refresh (unchanged from round 2).
- The gate is still created per iframe load: `createReadyRefreshGate()` is called inside the message effect (line 52), which re-runs per `frameKey` and `storyId`. `createReadyRefreshGate` is unchanged (`voice-lab-render.ts:147-156`).
- Strict checks unchanged. `isVoiceLabReadyMessage` (`:123-130`) checks the exact origin, a non-null matching source, the type and the storyId. `postVoiceLabRefresh` (`:133-141`) refuses `*` and an empty origin. The parent targets `http://localhost:5173`.
- Markup and classNames are untouched by round 3.

## Checks run (real output)

From `apps/web`:
```
$ npx vitest run src/lib/voice-lab-messages.test.ts
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  20:43:37
   Duration  230ms (transform 32ms, setup 0ms, import 50ms, tests 5ms, environment 0ms)

EXIT=0
```
```
$ npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```
```
$ npx eslint "src/app/stories/[storyId]/voice-lab/workspace.tsx" src/lib/voice-lab-render.ts
C:\...\apps\web\src\app\stories\[storyId]\voice-lab\workspace.tsx
  45:26  error  Error: Calling setState synchronously within an effect can trigger cascading renders
  > 45 |   useEffect(() => { void run(); }, [run]);            react-hooks/set-state-in-effect
  53:5   error  Error: Calling setState synchronously within an effect can trigger cascading renders
  > 53 |     setFrame('waiting'); // a new iframe (theme/font remount) has not reported ready yet
                                                               react-hooks/set-state-in-effect
✖ 2 problems (2 errors, 0 warnings)

EXIT=1
```
(eslint output trimmed of the rule's long explanation text; the two errors and the summary are verbatim. `voice-lab-render.ts` is clean. Line 45 already existed at HEAD per `git show HEAD:...`.)

## Not done
No browser check (theme or font change with 5173 down; one extra `/characters` GET per sync in DevTools). This is the remaining manual step before close.
