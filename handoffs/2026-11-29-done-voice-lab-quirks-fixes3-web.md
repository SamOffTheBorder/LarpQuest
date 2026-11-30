# Done note: voice-lab quirks fixes3 web

**By:** Codex, Builder lane  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-fixes3-web.md`

## Result
Done: implemented the scoped error-before-ready fix and regression coverage; independent review remains pending.

## What was done
- Root cause: the audio element's property error handler cleaned the clip and resolved readiness before the registered error listener ran; the readiness continuation could then play the cleaned element.
- Guarded `start` and `fail` using the active clip identity, so a removed clip cannot start or fail again; pause retains the active clip (`experiments/voice-lab/web/src/quirkPlayer.ts`).
- Exercised browser-order error dispatch, repeated cleanup and disconnect counts, play rejection, stale readiness after stop, and tail rejection using the real adapter (`experiments/voice-lab/web/src/quirkPlayer.test.ts`).

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `node --test --test-isolation=none src/quirkPlayer.test.ts` | pass | Exit 0; tests 12, pass 12, fail 0, cancelled 0, skipped 0, todo 0. |
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | pass | Exit 0; no output. |
| `npm run build` | skipped | Explicitly reserved for Manager in the handoff. |

## Failed or skipped
No checks failed. Build was skipped as instructed; real browser playback was not tested. Independent review has not yet occurred.

## Questions for the owner
None.

## Review
**Reviewer:** Pending, different model (Sol) per handoff.

## Next
Manager: request independent review, then run the reserved build.
