# Handoff: one-call Gatekeeper batch (group 8, part 2), fix round 2: finding R1

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 8.2 and 8.4, fix round 1

## Goal
Close finding R1 of the independent review: in a batch the model sees every action, but each saved ruling is identified by its own action's inputs only, and nothing tells the model to rule on each action independently.

## Read first
- `handoffs/2026-11-22-done-gatekeeper-batch-group8b-review.md` (finding R1, answers 3, 4 and 9, and the reproducer `handoffs/logs/group8b-review-sibling.test.ts`)
- `apps/web/src/lib/engine/gatekeeper.ts` (the batch prompt and system instruction), its tests, `docs/docs/architecture/validation-gatekeeping.md`

## Manager decision (binding)
The reviewer asked for a contract decision. It is this, and it keeps the contract the Gatekeeper has always had: **each action is ruled on its own**, against the rules, the canon and its own entity, exactly as the per-action call does, where the model never sees other players' actions. The batch is a cheaper way to ask the same independent questions; it is not a joint ruling. Therefore:

1. The identity of a ruling stays per action (unchanged hash, cross-mode reuse unchanged). A saved ruling is kept when another action in the turn is later edited, removed or ruled separately. Do not add sibling content to any hash.
2. The batch instruction must say so, plainly: rule on each action independently, as if it were the only action submitted; do not let one action's proposal change another action's verdict, limits or reasoning; do not refer to other actions in an action's reasoning; how the actions combine is the narrator's job. Put this in the batch-only instruction, not in the shared system prompt used by the per-action call.
3. Remove or correct any sentence in code comments, docs and the done note that says the hash covers everything that can influence a batch ruling. Say instead what is true: the hash covers the action's own inputs; the batch instruction requires independent rulings; a model may still be influenced by neighbouring text, which is one reason batch mode is opt-in.
4. Add this limit to the docs section on batch mode.

## Scope
- **Do:** `apps/web/src/lib/engine/gatekeeper.ts` (the batch instruction text and comments only), `gatekeeper.test.ts`, `turns.test.ts` if the regression fits better there, `docs/docs/architecture/validation-gatekeeping.md`, your done note.
- **Do not touch:** the hash, the per-action prompt and system prompt, the schema, the fallback logic, settings, anything else; the reviewer's files under `handoffs/logs/`.
- No model calls, no network, no database commands, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`. Run file-editing scripts from the project root.

## Acceptance checks
- [ ] A test that asserts the batch request carries the independence instruction, written against literal expected text (not derived from the same helper that produces it), and that the per-action request does not carry it and is byte-identical to before with fence ids normalized.
- [ ] A regression stating the contract: four actions ruled in a batch, the turn fails, one action is edited, the retry rules only the edited action and the other three keep their original single revision.
- [ ] Focused files, the full suite and `npm run typecheck` pass (paste totals).

## Return format
Add a "Round 2" section to `handoffs/2026-11-22-done-gatekeeper-batch-group8b.md`: the decision as implemented, the instruction text, tests by name, real output.

## If blocked
Stop and write the question in the done note.

## Gate
None.
