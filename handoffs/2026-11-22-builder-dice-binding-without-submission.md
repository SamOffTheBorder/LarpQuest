# Handoff: dice, follow-up migration: a binding GM check does not need a submission

**From:** Manager  **To:** Builder (the dice part 1 author)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 2.3, follow-up

## Goal
Correct one rule in `record_dice_roll` that contradicts the design. Found by the builder of the next part before writing any code (`handoffs/2026-11-22-done-dice-phase-b2a-services.md`).

## The defect
`supabase/migrations/20261123000020_dice_resolution.sql` line 323 refuses a binding check without a submission (`A binding check needs a submission`, DR422), and `supabase/tests/dice_resolution.sql` (near line 324) expects that refusal. Design D6 says the opposite: an owner or GM configured check is binding to its explicit objective and the submission is optional ("unattached objectives avoid this coupling"; D5: "Manual GM checks may resolve objectives without a submission"). Root cause: the part 1 brief said "at most one binding manual check per submission" and did not say that a binding check may have no submission; the function read it as "binding implies a submission", and two review rounds did not compare that rule with D6.

## Manager decisions (binding)
1. Migration 020 is **applied** locally and must not be edited. New migration `supabase/migrations/20261123000021_dice_binding_without_submission.sql` (no `begin`/`commit` of its own): `create or replace function record_dice_roll(...)` with the identical signature and body, minus that one refusal. Everything else stays exactly as approved: the one-binding-check-per-submission rule (it applies only when a submission is given), the unique index, the free-roll shape rules, the limits, the replay rules, the handler, `security definer`, `search_path`, owner. Repeat the revokes and the `service_role` grant if `create or replace` could change them (state what you verified).
2. A binding check without a submission still needs what a configured check needs: a check key, an objective, an outcome and tier computed by the server. A binding check without a submission can be recorded more than once on a turn (different objectives); the 20-per-actor limit bounds it.
3. `supabase/tests/dice_resolution.sql`: the case that expected DR422 for "binding without submission" now expects success and asserts the stored row (binding true, submission null, objective kept); add: two unattached binding checks on one turn both succeed; an unattached binding check by a player is still refused; the one-binding-check-per-submission collision still gives DR409. Also the two optional nits from the last review: build the "check key without grade" raw-insert row on a GM roll so it tests `dice_rolls_check_shape` on its own; and fix the sentence in `openspec/changes/dice-roll-system/specs/dice-resolution/spec.md` (near line 49) that can be read as receipts surviving a story delete (they are removed with their story).
4. The table check constraints from migration 020 must not need changing. If one of them also forbids a binding roll without a submission, stop and say so.

## Scope
- **Do:** the new migration; `supabase/tests/dice_resolution.sql`; the one spec sentence; the done note.
- **Do not touch:** applied migrations; any TypeScript (the function signature does not change, so `database.types.ts` stays as it is); creator mode files; other SQL tests; `.env.local`, `.env.development.local`. Several other jobs are active in the TypeScript tree.
- **Database:** migration 020 is applied, so verify with `(echo "begin;"; cat supabase/migrations/20261123000021_dice_binding_without_submission.sql; cat supabase/tests/dice_resolution.sql; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`. Do not load migration 020 again. Never `supabase db reset`, `supabase migration up`, `supabase db push`, or anything that commits. Afterwards the function in the database must still be the old one and the dice tables empty.
- Keep usage low: you know these files; read only what you need. No `npm test` needed (no TypeScript changes); run `npx openspec validate dice-roll-system` from the repository root.

## Acceptance checks
- [ ] A diff of the new function body against the one in migration 020 shows only the removed refusal (paste the diff).
- [ ] The updated test passes with the new migration and fails without it (run the test against the database as it is, without loading 021, and paste the failing line).
- [ ] After your runs: old function still in the database, dice tables empty, four stories present.

## Return format
Write `handoffs/2026-11-22-done-dice-binding-without-submission.md`: what changed, the diff, real output, anything not done as decided. Repeat it in your final message.

## If blocked
Stop and write the question in the done note.

## Gate
None. The Manager applies the migration locally after an independent read.
