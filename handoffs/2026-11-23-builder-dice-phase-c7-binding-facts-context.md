# Handoff: dice Phase C job C7: binding facts and their place in the narrator's context

**From:** Manager  **To:** Builder  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.5 (plan job C7)

## Goal
When a turn has binding dice results, the narrator must be told, as a required part of its prompt, what each result decided: which action, what the action was trying to do, the outcome that stands (after any GM override), and the limits the Gatekeeper froze for it. This job builds two things and wires them to nothing: (1) a small database-free module that defines those facts, orders them and renders them, and (2) an optional input on context assembly that places the rendered facts in the required part of the prompt, counted against the token budget. A later job reads the turn's stored plan and feeds this. With no facts, context assembly must produce exactly the bytes it produces today.

## Read first
- `handoffs/2026-11-22-done-dice-phase-c-plan.md` section 5 (paragraphs "Shared internal data contract" and "Context") and row C7 of the job table
- "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md`, points 4, 8 and 12; `design.md` D6 and D7; `openspec/changes/dice-roll-system/specs/` (the scenarios about binding outcomes and hidden rolls)
- `apps/web/src/lib/engine/context.ts` (`AssembleContextInput` near line 90, `assembleContext` near line 241, the required parts and the budget check near lines 349 to 359) and `context.test.ts`
- `apps/web/src/lib/ai/untrusted.ts` (`untrustedSections`, `PromptSection`, fences and the nonce)
- `apps/web/src/lib/engine/resolution-models.ts` lines 1 to 12 (`OUTCOMES`, `DIFFICULTIES`), `apps/web/src/lib/engine/dice.ts` lines 60 to 90 (how a receipt's original and effective outcome and override head are projected today)
- `supabase/migrations/20261123000024_dice_turn_plans.sql` lines 166 to 172 and the done note `handoffs/2026-11-22-done-dice-phase-c2-turn-plan-table.md` (snapshot action statuses: `automatic`, `manual`, `no_check`, `check_unavailable`): read only, to keep names aligned
- `CLAUDE.md` constraint 1

## Manager decisions (binding)
1. **New file `apps/web/src/lib/engine/dice-binding.ts`,** pure: no database, no clock, no randomness, no import of `server-only` modules that reach the database. It exports:
   - `BindingFact`: `rollId`, `submissionId` (null for a GM check not attached to an action), `submissionOrder` (null when unattached), `actionText` (what the action attempts: for an attached check the submission's own text; for an unattached GM check null), `objectiveLabel` (the roll's stored objective, at most 200 characters), `limits` (the frozen Gatekeeper limits for that action, possibly empty), `narrativeCost` (frozen, or null), `originalOutcome`, `effectiveOutcome` (both from the engine's `OUTCOMES`), `overridden` (boolean), `hidden` (boolean), `hiddenAudience` (`gm_only` or `all_members`, as stored on the roll), `source` (`automatic` or `manual`).
   - `UnavailableCheckFact`: `submissionId`, `submissionOrder`, `actionText`, `limits`, `narrativeCost`. It means: this action should have had a check and adjudication failed, so nothing decided its outcome.
   - `orderBindingFacts(facts)`: a new array in a total, deterministic order: attached facts by submission order, then submission id, then roll id; unattached facts after all attached ones, by roll id. Same input in any order gives the same output.
   - `memberReadableFacts(facts)`: the facts a non-GM member may be shown: every fact that is not hidden, plus hidden facts whose audience is `all_members`. (The validator job uses it; this job only tests it.)
   - `renderBindingSections(facts, unavailable)`: returns `PromptSection[]` (empty when both lists are empty). Trusted text carries the rules; everything written by a player, a GM or a model (action text, objective label, limits, narrative cost) is untrusted and fenced by the existing mechanism.
2. **What the narrator is told (trusted text), in substance:** these outcomes are already decided and bind the chapter; narrate each action so its result matches the stated outcome and stays within the stated limits; a partial outcome carries a cost or complication; a critical outcome applies to the named objective only and does not grant more than was attempted; never state or hint at dice, numbers, difficulty, targets, modifiers or that a roll happened, for any fact marked hidden, and never present mechanics as prose for any fact; for an unavailable check, do not decide the action's success or failure: bring the scene to the point of the attempt and leave the result open. One wording per outcome, taken from a single table keyed by the engine's `OUTCOMES` tuple (a `Record<Outcome, string>`, so adding an outcome is a compile error until worded). No per-model, per-genre or per-story branch.
3. **What the narrator is not given:** faces, totals, targets, difficulty tiers, check keys, modifiers, field values, the original outcome of an overridden roll, the override reason. The narrator sees the effective outcome only. `BindingFact` deliberately has no field for those; do not add one.
4. **Context assembly.** `AssembleContextInput` gains one optional field, `dice?: { facts: readonly BindingFact[]; unavailable: readonly UnavailableCheckFact[] }`. When present and not both empty, `assembleContext` renders the sections with the same fence and nonce as the rest of the prompt, places them directly after the player actions section and before the closing constraints, and includes them in the required parts, so they count in `requiredTokens` and an overflow raises the existing `ContextBudgetError` instead of dropping or truncating a binding. Never trimmed, never moved to the optional tail.
5. **Unchanged without dice.** Absent, or present with two empty lists: `assembleContext` returns exactly what it returns today (prompt text, token counts, every field of `AssembledContext`). Pin it: before changing the file, capture the current output for at least three existing fixtures of differing shape and assert equality after.
6. **No new field on `AssembledContext`** unless a test needs to see which facts were rendered; if you add one, it is additive and optional.
7. **Limits to state in the done note, not to fix:** nothing calls the new input yet; whether a model obeys the instructions is not something a unit test shows; the validator (a later job) is the check on it.

## Scope
- **Do:** new `apps/web/src/lib/engine/dice-binding.ts` and `dice-binding.test.ts`; `context.ts`, `context.test.ts`; tick task 4.5 only if its text is fully met by this job (read it; if it also requires the turn wiring, leave it unticked and say so); the done note.
- **Do not touch:** `turns.ts`, `gatekeeper.ts`, `dice.ts`, `resolution-models.ts`, `validator*.ts`, `rule-engine.ts`, `gateway.ts`, anything under `lib/ai/` except reading, migrations, docs, `package.json`, any `.env*` file. Other agents are editing `gatekeeper.ts`, `rule-engine.ts`, `gateway.ts` and docs now.
- Checks from `apps/web`: full suite and `npm run typecheck` (Codex in its sandbox: `npm test -- --configLoader native --pool threads`); from the repository root `npx --no-install openspec validate dice-roll-system`. No network or model call, no database commands, no build, no dev server, no new dependency, no git branch or commit steps.

## Acceptance checks
- [ ] Ordering: a shuffled list of attached, unattached, same-order and same-submission facts always renders in the decided order (table test with at least six permutations).
- [ ] `memberReadableFacts`: the four combinations of hidden and audience.
- [ ] Rendering: every outcome of `OUTCOMES` has its wording; an overridden fact shows the effective outcome and nothing of the original; no rendered text contains a number taken from a roll (there is none to take: assert the type has no such field by a compile-time test or a comment naming the decision); a hostile action text or limit that imitates a heading or a fence stays inside its fence (use the existing fence tests' technique).
- [ ] Unavailable check: rendered with the leave-open instruction and no outcome.
- [ ] Context: with facts, the section sits after player actions and before the constraints and its tokens are counted in the required total; a budget just below the required total raises `ContextBudgetError` with the right numbers; optional material is trimmed before any binding would be.
- [ ] Decision 5's equality for three fixtures, with `dice` absent and with two empty lists.
- [ ] Each new behaviour test shown failing before the change where there is a before (the context placement and budget tests); full suite green, typecheck exit 0, spec valid (paste totals).

## Return format
Write `handoffs/2026-11-23-done-dice-phase-c7-binding-facts-context.md` from `~/.agents/templates/done-note.md`: the exact exported types and functions, the rendered text for one fixture with one fact of each kind (so a reviewer can read what the narrator will see), real check output, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
