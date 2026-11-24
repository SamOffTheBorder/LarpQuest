# Handoff: saved Gatekeeper rulings (group 8, part 1), fix round 2: finding R1

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 8.1 and 8.3, fix round 1

## Goal
Close finding R1 of the independent review: when one action's Gatekeeper call fails with an ordinary error, the turn is marked failed while the other actions' calls are still running, so an immediate retry calls the Gatekeeper again for an action whose first call is about to succeed.

## Read first
- `handoffs/2026-11-22-done-gatekeeper-rulings-group8a-review.md` (finding R1 and its reproducer `handoffs/logs/gatekeeper-group8a-review-race.test.ts`, output in `handoffs/logs/gatekeeper-group8a-review-race-output.txt`)
- `apps/web/src/lib/engine/turns.ts`: `evaluateTurnProposals` (the `Promise.all` over actions) and the caller that marks the turn failed

## Root cause (reviewer, accepted by the Manager)
`Promise.all` rejects on the first failed action, and the caller treats that as all actions finished. The handoff's claim that overlapping Gatekeeper spend needs a rare stale recovery was wrong on this ordinary path.

## Manager decisions (binding)
1. `evaluateTurnProposals` waits for every admitted action to settle before it returns or throws. Successful actions are saved as usual. If any action failed, throw the first failure in submission order, unchanged (same error object and type), after all have settled. `take_as_fact` audit writes are part of the same set and are awaited the same way.
2. Nothing else changes: no lease, no new timeout, no change to error types, to what is saved, or to the call count on a first generation without failures. Calls still run concurrently.
3. Correct the docs sentence and the done note where they say overlapping spend needs a stale recovery: after this fix it needs a second generator (stale recovery) only.

## Scope
- **Do:** `apps/web/src/lib/engine/turns.ts` (`evaluateTurnProposals` only), `turns.test.ts`, the sentence in `docs/docs/architecture/validation-gatekeeping.md`.
- **Do not touch:** anything else, including migrations, SQL tests, `gatekeeper.ts` unless the fix cannot be made without it (say why), and the reviewer's files under `handoffs/logs/`.
- No model calls, no network, no database commands, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`. Run file-editing scripts from the project root.

## Acceptance checks
- [ ] A generation-level test in `turns.test.ts`, failing before the fix: two actions, one rejects with a transport error while the other's response is deferred; the turn is not marked failed until the deferred call settles; the deferred action's ruling is saved; an immediate retry makes exactly one Gatekeeper call (the failed action), three in total.
- [ ] Two failing actions: the error thrown is the first in submission order, with its original type.
- [ ] The reviewer's reproducer passes when run as its note describes (do not edit it; if it cannot pass for a reason other than the defect, say why).
- [ ] Focused files, the full suite and `npm run typecheck` pass (paste totals).

## Return format
Add a "Round 2" section to `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md`: root cause, change, tests by name, real output.

## If blocked
Stop and write the question in the done note.

## Gate
None.
