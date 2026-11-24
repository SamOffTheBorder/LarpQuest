# Done note: creator poll Gatekeeper test

**By:** Codex (Builder)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-creator-poll-gatekeeper-test.md`

## Result
Partly done: all four requested cases pass in the focused test file and typecheck passes, but the full suite fails in an unrelated model bake-off test.

## What was done
- Added four real generation-path tests with mocked models for poll action moderation, proposal adjudication and saved ruling, narrator input, model-call parity, mixed actions and provenance exclusion, and moderation block with immutability (`apps/web/src/lib/engine/turns.test.ts`).
- Appended verification addendum without ticking task 4.2 (`openspec/changes/creator-mode-and-viewer-polls/verification.md`).

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Four cases | pass | Focused `npm test -- --configLoader native --pool threads src/lib/engine/turns.test.ts`: Test Files 1 passed (1), Tests 118 passed (118), exit 0. |
| Extra model call mutation | pass | Temporarily inserted fake poll-only model call in mock. Targeted test exited 1: expected `[moderator, gatekeeper, narrator, validator]`, received `[moderator, fake-extra-call, gatekeeper, narrator, validator]`; removed injection. |
| Full suite | fail | Two runs: Test Files 1 failed, 144 passed (145); Tests 1 failed, 1874 passed (1875), exit 1. `src/lib/ai/model-bakeoff.test.ts` / `scripts/model-bakeoff.test.ts:144`: expected `['writer-B.md']` to have length 2 but got 1. |
| `npm run typecheck` | pass | `tsc --noEmit`, no diagnostics, exit 0. |

## Failed or skipped
Full suite failed twice as shown above. No production build, database commands, or browser checks were run, per handoff scope. Independent review is pending.

## Questions for the owner
None.

## Review
**Reviewer:** Pending a different agent.

## Next
Manager to arrange independent review and route the unrelated full-suite model bake-off failure to its responsible owner.
