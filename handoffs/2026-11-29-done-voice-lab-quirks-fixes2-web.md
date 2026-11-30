# Done note: voice-lab quirk sounds second-review fixes (web)

**By:** Codex (Builder lane)  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-voice-lab-quirks-fixes2-web.md`

## Result
Done: implemented R4 audio cleanup and the requested scheduler and adapter regressions.

## What was done
- Root cause: clip removal discarded scheduler references without unregistering readiness listeners, settling readiness, clearing media, or disconnecting Web Audio nodes.
- Extracted the browser adapter with idempotent cleanup and wired cleanup to stop, natural end, failures, stale readiness and tail rejection; pause keeps the clip available for resume (`experiments/voice-lab/web/src/quirkPlayer.ts`, `experiments/voice-lab/web/src/screens/ChapterPlayer.tsx`).
- Extracted the session/run/stopped start decision used by the playing handler; tested it along with adapter stop, late readiness, end and pause/resume (`experiments/voice-lab/web/src/quirkPlayer.test.ts`).

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `node --test --test-isolation=none src/quirkPlayer.test.ts` | pass | Exit 0; tests 10, pass 10, fail 0, cancelled 0, skipped 0. |
| `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.app.json` | pass | Exit 0; no output. |
| `npm run build` | skipped | Handoff reserves this for the Manager. |

## Failed or skipped
No checks failed. Build skipped as instructed; real browser audio playback was not exercised.

## Questions for the owner
None.

## Review
**Reviewer:** Pending a different agent (Sol), as requested in the handoff.

## Next
Manager: obtain independent review and run the reserved build.
