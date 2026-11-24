# Done: dice Phase C job C2, turn plan table and its commit and read functions

**From:** Builder (Claude Sonnet)  **To:** Manager  **Date:** 2026-11-22  **Task id:** `dice-roll-system` 4.2 (not ticked)

## What was done
- New migration `supabase/migrations/20261123000024_dice_turn_plans.sql` (no transaction statements, edits nothing applied, replaces no function).
- New test `supabase/tests/dice_turn_plans.sql` (`begin;` first, `rollback;` last).
- This note. Nothing else touched. The migration is NOT applied to the local database.

## Files changed
The three files above only.

## Function signatures and returned JSON
- `commit_dice_turn_plan(p_story_id uuid, p_actor_id uuid, p_turn_id uuid, p_input_hash text, p_snapshot jsonb, p_rolls jsonb) returns jsonb` (security definer, `search_path = public, pg_temp`, EXECUTE service_role only).
  Keys: `created` (bool), `plan` (the `dice_turn_plans` row as JSON: id, story_id, turn_id, turn_number, format_version, intent_hash, input_hash, snapshot, manual_roll_ids, created_by, created_at), `roll_ids` (array, commit order), `manual_roll_ids` (array, creation order).
- `read_dice_turn_plan(p_story_id uuid, p_actor_id uuid, p_turn_id uuid) returns jsonb` (stable, same security). SQL null when no plan; else keys `plan`, `roll_ids`, `manual_roll_ids`, `intent_matches` (bool).
- Private (no grants to anyone): `dice_turn_intent_hash(uuid)`, `dice_json_int/text/bool/uuid(jsonb,text)`, `dice_check_roll_numbers(...)` (the shared numeric checks).
- Roll element keys in `p_rolls`: submission_id, entity_id, dice_count, dice_sides, constant, faces, die_sum, modifier_total, total, modifiers (default []), check_key, objective, difficulty, target, outcome, success_count, hidden (default false), resolution_model, resolution_config. Snapshot action entry: `submission_id`, `status`, `roll_id` (manual only).
- Errors: DR403 not a member, DR404 turn not found, DR409 turn not generating / intent changed / duplicate request key, DR422 every validation. A check_key shape violation surfaces as the table's own 23514 (same as `record_dice_roll`), still atomic.

## Actor rule mirrored
`claim_moderated_generation`: the actor must be a member of the story (any role, spectators included); its 42501 is mapped to DR403 'This member may not generate'. The role is read from `story_members`, never supplied. Unknown/null actor refused (null is DR422).

## Intent hash
SHA-256 hex of `coalesce(jsonb_agg(jsonb_build_array(id, content, proposals, take_as_fact) order by id), '[]')::text` over the turn's submissions. Entity and user are excluded (tested). The id is included.

## Design choices left to me
- Replay path locks the turn, checks membership, then compares hashes; candidates are never read.
- `commit` checks membership before the stored-plan lookup, so a non-member cannot replay.
- Snapshot size is `octet_length(snapshot::text) <= 262144`, enforced both in the function and as a table check.
- `created_at` of automatic rolls uses `clock_timestamp()` so creation order is stable inside one transaction; roll ids are returned in that order.
- Roll list over 32 elements is refused as 'Roll list refused' before entry matching; 33 automatic entries are refused as 'Too many automatic checks'.
- Non-integer/typed fields in a roll raise DR422 via the JSON helpers; a face that is not a number is reported as 'A face is outside 1..sides'.
- `created_by` stores the actor.

## Checks run (real output)
Counts query (auth.users|universes|universe_versions|stories|story_members|dice_rolls|usage_log|table-is-null) before first run: `7|13|28|4|4|0|41|t`. After every run below, including three runs that failed on test bugs while I fixed them: `7|13|28|4|4|0|41|t` (unchanged each time).
- New test, run as `(echo 'begin;'; cat migration; cat test) | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres`: `NOTICE: dice_turn_plans.sql: all assertions passed` (plus the expected nested-begin warning).
- `dice_resolution.sql`: `all checks passed`. `dice_universe_config.sql`: `all assertions passed`. `delete_chapter.sql`: `all assertions passed`. All with the migration present, same counts after.
- `rls_coverage.sql` (with `echo 'rollback;'` appended): `RLS coverage OK ...` and `Append-only constraints OK.`; counts unchanged.

## Failed or skipped, and a finding
- **Pre-existing defect, not changed:** deleting a turn (directly or through `delete_chapter`) fails with a foreign key violation `dice_rolls_submission_fkey` whenever a dice roll is still attached to one of the turn's submissions. Reproduced with `record_dice_roll` alone and no plan. Cause: the turn delete cascades its submissions while the roll's `turn_id` set-null update re-checks the already-deleted submission. Automatic rolls are always attached to a submission, so once plans are used, `delete_chapter` of a turn with automatic rolls will fail. I did not touch 020/021. Needs an owner/Manager decision (fix in a later migration). The test shows the chapter purge with an empty plan and the turn delete after detaching the submissions.
- Two concurrent commits cannot be shown in one session; the `for update` lock on the turn row is the guard. The Manager runs that after application.
- The brief's "plan with automatic rolls plus `delete_chapter`" acceptance is therefore met only for plans without submission-attached rolls.

## Open questions for the owner
1. Spectators pass the mirrored actor rule and so may commit or replay a plan (unlike `record_dice_roll`, which refuses spectators). Add a role restriction?
2. Fix the turn-delete foreign key ordering defect above, and in which migration?
