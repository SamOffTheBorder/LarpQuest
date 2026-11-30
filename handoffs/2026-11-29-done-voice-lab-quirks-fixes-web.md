# Done note: voice-lab quirk timing fixes (web)

**By:** Codex (GPT-6, Builder lane)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-fixes-web.md`

## Result
Done: implemented F1 and F5 in the scoped web player, pending independent review.

## What was done
- F1 root cause: the one-shot `playing` listener required exactly zero media time, dropping the overlay when the first event arrived later. It now starts for the live session regardless of initial position, and cue delays account for the current media position (`experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`, `experiments/voice-lab/web/src/quirkPlayer.ts`).
- F5 root cause: timers and the tail guard used wall time, and the guard ran before audio loading. Pending cues now poll the injected narration clock, and loaded audio checks remaining narration time and session liveness immediately before playback. Pause and stop hold or invalidate loading clips (`experiments/voice-lab/web/src/quirkPlayer.ts`, `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`).
- Added focused positive-start, stalled-clock, and delayed-load regressions (`experiments/voice-lab/web/src/quirkPlayer.test.ts`).

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `node --test --test-isolation=none src/quirkPlayer.test.ts` | pass | Exit 0: tests 8, pass 8, fail 0, skipped 0. Includes all five existing tests. |
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | pass | Exit 0; no output. |
| No `npm run build` | pass | Not run, as directed. |

## Failed or skipped
- No build, as directed; Manager runs it. Browser playback and audible mixing were not tested; independent review remains outstanding.
- One initial edit command failed with `UnicodeDecodeError` reading ChapterPlayer using the system default encoding; reran with UTF-8 successfully.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending a different agent than the author.

## Next
Manager: arrange independent review and run the build and browser playback checks.
