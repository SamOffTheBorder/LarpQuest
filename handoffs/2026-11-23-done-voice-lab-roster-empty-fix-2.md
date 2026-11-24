# Done: Voice Lab roster fix, round 2

Root cause of the loop: the parent refreshed on every ready message and the iframe re-announced ready on every refresh, so they ping-ponged forever.

## Changes
1. Loop (finding 1)
   - `experiments/voice-lab/web/src/App.tsx` refresh handler: removed `announce()` (about line 80).
   - `apps/web/src/lib/voice-lab-render.ts`: new pure helper `createReadyRefreshGate()` (end of file); refreshes at most once, only when synced.
   - `workspace.tsx` message effect (~line 52-61): a gate is created per effect run (re-created when the iframe key changes, so one refresh per iframe load); refresh only if `gate.onReady(syncedRef.current)`.
   - Tests added in `apps/web/src/lib/voice-lab-messages.test.ts`: gate not consumed before sync; a frame that answers every refresh with ready yields exactly one refresh.
2. Finding 2: removed iframe `onLoad` (workspace.tsx ~line 109). Frame status becomes Ready only from the checked ready message; otherwise Unavailable after the 8s timer.
3. Finding 3: `runningRef` in-flight guard at the top of `run()` (line 24-25), cleared in a `finally` (line 41). Overlapping focus/click calls are skipped; no throttle.
4. Finding 4: `refreshSeq` counter in `refresh` in App.tsx (lines 55-60); a stale result is discarded.

## Checks
- `npx vitest run src/lib/voice-lab-messages.test.ts`: 1 file passed, 9 tests passed.
- `npm run typecheck` (apps/web): tsc --noEmit, exit 0, no output.
- `npx tsc -b` (experiments/voice-lab/web): exit 0, no output.

## Skipped
Finding 5 (referrer fallback) left alone. No browser/runtime verification performed; no processes touched.
