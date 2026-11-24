# Handoff: review the dice follow-up migration (binding check without a submission)

**From:** Manager  **To:** Reviewer (Codex; a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 2.3 follow-up, review 1

## Goal
A read-only review of one small migration before the Manager applies it locally. Decide whether it does exactly what it should and nothing else.

## Read first
- `handoffs/2026-11-22-builder-dice-binding-without-submission.md` (the brief: the defect, four binding Manager decisions) and `handoffs/2026-11-22-done-dice-binding-without-submission.md`
- `handoffs/2026-11-22-done-dice-phase-b2a-services.md` (who found the defect and why)
- `openspec/changes/dice-roll-system/design.md` D5 and D6; `specs/dice-resolution/spec.md`
- `supabase/migrations/20261123000020_dice_resolution.sql` (applied; the approved function and table definitions) and `supabase/migrations/20261123000021_dice_binding_without_submission.sql` (new, not applied)
- `supabase/tests/dice_resolution.sql`: the changed cases (binding without submission, two unattached binding checks, a player's unattached binding check, the check-shape raw insert)

## Manager evidence (7:25 PM)
A mechanical diff of the function text in 020 against 021 shows only `create function` becoming `create or replace function` and the three lines of the removed refusal. In one rolled-back transaction, migration 021 plus `dice_resolution.sql` prints `all checks passed` and `rls_coverage.sql` passes; without 021 the test fails at the new case with `A binding check needs a submission`. The database still holds the old function and no dice rows. You have no Docker: judge by reading; do not try to run SQL.

## Questions to answer
1. Is the function in 021 identical to the one in 020 except for the removed refusal (do your own comparison)? Same signature, `security definer`, `search_path`, language, return type? Does `create or replace` keep the owner and the existing grants, and are the revoke and grant statements after it correct and harmless?
2. With the refusal gone, trace a binding check without a submission through the rest of the function and the table: which rules still apply (check key, objective, outcome, tier, role, turn state, the 20-per-actor limit, replay)? Does any later statement assume a submission when `p_binding` is true (the one-binding-per-submission lookup, the unique index, the unique-violation handler, a table check)? Can a player record one?
3. Does this match D5 and D6, including "at most one binding manual check may attach to a submission" and "a second distinct request conflicts"? Is anything in D6 about unattached objectives still not honoured?
4. Do the changed test cases assert what their labels say, and would each fail if the refusal were put back or if a player were allowed to record an unattached binding check? Is the changed raw-insert case now testing `dice_rolls_check_shape` on its own?
5. Is the corrected spec sentence accurate against the foreign keys in migration 020 (story delete removes receipts; turn, submission, entity and account deletes keep them with the reference nulled)?
6. Anything in this migration that should not be applied.

## Scope
- **Do:** read. Write only the review note under `handoffs/`.
- **Do not:** edit any source, spec, migration or test; run database commands, builds, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-binding-without-submission-review.md`: findings with `file:line`, each marked fix-now or owner-decision, and a one-line verdict: APPROVE or CHANGES NEEDED.

## Gate
None.
