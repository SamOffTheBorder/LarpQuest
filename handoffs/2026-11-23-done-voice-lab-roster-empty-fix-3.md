# Done: Voice Lab roster fix, round 3

## Root cause
The frame status was set to Ready once and never reset when the iframe remounted (theme or font change), so the 8 s Unavailable timer never armed for the new frame.

## Changes
- `apps/web/src/app/stories/[storyId]/voice-lab/workspace.tsx:53`: `setFrame('waiting')` at the top of the message effect, which re-runs on `[storyId, frameKey]`. On initial mount it is a no-op (state is already `'waiting'`) and runs before any message can arrive. A re-sync (`run()`) does not touch it. Ready still comes only from the checked ready message.
- `workspace.tsx:67`: the timer effect deps are now `[frame, frameKey]`, so the 8 s timer restarts on a remount even when the state was already `'waiting'` (otherwise an old timer could fire early).
- `apps/web/src/lib/voice-lab-render.ts:55`: snapshot fetch now has `signal: AbortSignal.timeout(8_000)`. It goes through the existing catch, "Voice Lab is unavailable..." message.

## Test
Skipped: the remount reset is React effect wiring, not expressible in the existing pure helpers (`createReadyRefreshGate`, `isVoiceLabReadyMessage`). No component test setup exists, and I added none.

## Checks (from apps/web)
```
npx vitest run src/lib/voice-lab-messages.test.ts
 Test Files  1 passed (1)
      Tests  9 passed (9)
EXIT=0
npm run typecheck  (tsc --noEmit)
EXIT=0
```

## Not done
No browser verification of a theme or font change with port 5173 down.
