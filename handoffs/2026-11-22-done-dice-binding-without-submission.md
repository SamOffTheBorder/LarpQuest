# Done: dice, a binding GM check does not need a submission (2026-11-22, Builder: Claude Sonnet 5.5)

## What changed
- New `supabase/migrations/20261123000021_dice_binding_without_submission.sql`: `create or replace function record_dice_roll` with the identical signature and body of migration 020, minus the refusal `A binding check needs a submission` (DR422). Migration 020 untouched. The one-binding-check-per-submission rule, the unique index, free-roll shape rules, limits, replay rules, handler, `security definer`, `search_path` are unchanged. `create or replace` keeps owner and ACL; I restated the same `revoke ... from public, anon, authenticated` and `grant execute ... to service_role` for record_dice_roll at the end of the file anyway. No begin/commit in the file. Table check constraints did not need changing (the test stores a binding roll with a null submission, so none forbids it).
- `supabase/tests/dice_resolution.sql`: the "binding without submission" DR422 case now expects success and asserts the stored row (binding true, submission null, objective kept, requested_via gm). Added: two unattached binding checks on one turn both succeed; a player's unattached binding check is still DR403; the existing DR409 cases for a second binding check on one submission are unchanged and still pass. Nit: the "check key without grade" raw insert now carries `requested_via: gm`, so it hits `dice_rolls_check_shape` on its own.
- `openspec/changes/dice-roll-system/specs/dice-resolution/spec.md`: the lifecycle sentence now says turn, submission, entity or account deletion nulls the references and keeps the receipt, and receipts are removed together with their story.

## Function diff (020 body, lines 228-370, against the body in 021)
```
1c1
< create function record_dice_roll(
---
> create or replace function record_dice_roll(
96,98d95
<   if p_binding and p_submission_id is null then
<     raise exception 'A binding check needs a submission' using errcode = 'DR422';
<   end if;
```
(The rest of the 021 file is a header comment and the restated revoke/grant.)

## Results
- With 021 (`begin; 021; test; rollback;`): `NOTICE:  dice_resolution.sql: all checks passed`, rc 0. (The test file rolls back itself, so psql's trailing `rollback` warned "there is no transaction in progress"; nothing was committed.)
- Without 021 (test only, against the database as it is): fails
  `ERROR:  A binding check needs a submission` from `record_dice_roll ... line 86 at RAISE`, via `fr` at the new unattached-binding case.
- After the runs: dice_rolls 0, dice_roll_overrides 0, dice_roll_events 0, stories 4; the function in the database still contains "needs a submission" (the old one).
- `npx openspec validate dice-roll-system`: valid.
- No TypeScript touched; `npm test` not run, as decided.

## Not done / notes
Nothing skipped. Migration 021 is not applied (rolled back only). Not reviewed.
