# Review: Voice Lab roster fix, round 2

**Reviewer:** Claude Opus (subagent; the author was Claude Sonnet)  **Date:** 2026-11-23
**Scope:** static review plus the three requested checks. Read-only apart from this note. No processes started or stopped, no DB commands, no git writes (only a read-only `git diff`), no `.env*` read.

## Verdict: REQUEST CHANGES (one small fix-now)

The loop is gone and the roster fills on a first visit in both load orders. One item from the brief is still not met: the "Embedded UI" status does not go back to Waiting when the iframe remounts. A theme or font change after a failed reload can therefore still show Ready. The fix is one line. Everything else passes.

## Findings, ranked

### 1. FIX-NOW (small): status keeps the old frame's Ready across a remount
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:15,55,62-66,109`. `frame` is set to `'ready'` once (line 55) and is never reset when `frameKey` changes. The iframe remounts (`key={frameKey}`, line 109), but `frame` stays `'ready'`. The 8 s timer effect (lines 62-66) only arms while `frame === 'waiting'`, so it never starts for the new frame.
- Result: change theme or font while Voice Lab's web server (5173) is down, and "Embedded UI" still reads Ready. Round 1 flagged this as "Related, low" under finding 2. The round-2 done note does not mention it, and brief item 3 ("recovers correctly after a remount") asks for it.
- Fix: reset `frame` to `'waiting'` whenever `frameKey` changes. For example, call `setFrame('waiting')` at the top of the message effect at lines 51-61, which already re-runs on `frameKey`. Or add a separate `useEffect(() => setFrame('waiting'), [frameKey])`. The timer then re-arms, and the new frame's checked ready message sets Ready again.
- Recovery from `'error'` already works: a late valid ready message sets `'ready'` (line 55).

### 2. Low / owner-decision: the in-flight guard depends on a snapshot fetch that has no timeout
- `workspace.tsx:24-25,40-42` and `apps/web/src/lib/voice-lab-render.ts:55`. The guard is cleared in `finally`, so every path that settles clears it: success, a thrown error, the `/health` 4 s `AbortSignal.timeout`, and the sync's 8 s timeout (`voice-lab-render.ts:78`). Those all reject into `catch` and then reach `finally`. But the same-origin `/api/stories/.../voice-lab/snapshot` fetch has no timeout. If the Next server hangs on it, `run()` stays pending until the browser gives up, which can take minutes. Focus re-syncs are skipped for that time and "Sync roster" stays disabled. It clears itself afterwards, so it cannot stick for good. An `AbortSignal.timeout(8_000)` on that fetch would bound it. Not blocking.

### 3. Low: the stale-fetch counter discards an older success when a newer fetch then fails
- `experiments/voice-lab/web/src/App.tsx:55-65`. The counter is correct for its purpose: every call takes a new `seq`, only the latest result is applied, and a stale failure is ignored. Edge case: a mount fetch is superseded by the post-sync refresh, and the refresh then fails. The older good result was already thrown away, so the list keeps its previous value (possibly empty). This needs the service to fail between two back-to-back GETs, so it is unlikely. Acceptable as is.

### 4. Info: the gate test is close to a tautology
- `apps/web/src/lib/voice-lab-messages.test.ts:40-50` checks the gate in isolation, so it cannot catch a regression in how `workspace.tsx` wires it up. That is fine for a pure helper. The browser round trip is still unverified (see "Not done").

## Confirmations requested in the brief

**1. No message loop: confirmed.**
- The iframe's refresh handler (`App.tsx:77-81`) now only calls `refresh()`. `announce()` runs only in the effect body (line 75), so ready is posted once per mount of that effect (deps `embedded, storyId, refresh`, all stable for one frame load). A refresh can never cause a ready.
- On the parent side, even if the frame did re-announce, `createReadyRefreshGate` (`voice-lab-render.ts:147-156`) allows at most one ready-driven refresh per effect run (`workspace.tsx:52,57`).
- Ready before the sync finishes: Ready is shown, `gate.onReady(false)` returns false and does not use up the gate. When the sync finishes, `run()` posts one refresh (line 35). The frame refetches and stops there.
- Ready after the sync finishes: `run()`'s refresh either goes to `about:blank` and is dropped, or reaches the frame before its listener is attached and is ignored. The ready message then passes the gate (`synced = true`) and sends one refresh. Stop.
- Focus re-sync: `run()` sends one refresh at the end, and the frame refetches without announcing. That is 3 requests plus 1 GET. No chain.
- Remount from a theme or font change: the new iframe announces once. The message effect re-ran on `frameKey` with a fresh gate, so there is one refresh (synced is already true). Stop.

**2. Roster fills on a first visit in both orders: confirmed.** The case in the brief (sync finishes after ready has already arrived) works because the gate is not used up while `synced` is false (test at `voice-lab-messages.test.ts:35-39`). `run()` also posts the post-sync refresh directly at `workspace.tsx:35`, without going through the gate. That post reaches a frame whose listener is already attached, because the frame attaches its listener in the same synchronous effect that announces (`App.tsx:75,82`).

**3. Embedded UI status: partly confirmed.** It reads Ready only from the checked message (`onLoad` was removed, line 109 per the diff). It reads Unavailable after 8 s when no ready arrives (lines 62-66). It does **not** reset on a remount (finding 1).

**4. In-flight guard cannot get stuck: confirmed, with finding 2's caveat.** The guard is set after the early return and cleared in `finally` on every settled path, aborts and timeouts included. React strict mode in dev: the mount effect runs twice. The second `run()` sees `runningRef.current === true` and returns, so only one sync runs. Refs survive the strict-mode effect replay, and the first run's `finally` clears the guard. Unmounting mid-run leaves nothing behind, because a new mount gets a new ref.

**5. Stale-fetch counter: correct** (see finding 3 for the one edge case).

**6. Strict checks, no `*`, look unchanged: confirmed.**
- Parent: `isVoiceLabReadyMessage` (`voice-lab-render.ts:123-130`) checks the exact origin, a non-null source equal to the iframe's `contentWindow`, the type and the storyId. `postVoiceLabRefresh` (`:133-141`) refuses `*`, an empty origin and a missing target, and posts to `http://localhost:5173`.
- Iframe (`App.tsx:73-79`) posts to `parentOrigin` and checks origin, `source === window.parent`, type and storyId.
- `git diff` on `workspace.tsx`: every `className` is byte-identical. The iframe line changed only by adding `ref`, using `frameKey` and dropping `onLoad`. No markup was added or removed. Round 1's finding 5 (referrer fallback `:3000`) is still open as an owner-decision, unchanged.

## Checks run (real output)

From `apps/web`:
```
$ npx vitest run src/lib/voice-lab-messages.test.ts
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web

 Test Files  1 passed (1)
      Tests  9 passed (9)
   Start at  20:41:11
   Duration  158ms (transform 24ms, setup 0ms, import 36ms, tests 4ms, environment 0ms)

EXIT=0
```
```
$ npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit

EXIT=0
```
From `experiments/voice-lab/web`:
```
$ npx tsc -b
EXIT=0
```
(no output)

## Not done
No browser verification: no manual visit with DevTools Network open to confirm exactly one extra `/characters` GET per sync. That should happen once finding 1 is fixed.
