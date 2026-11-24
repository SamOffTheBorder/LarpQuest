# Review: dice Phase C job C2, turn plan table (migration 024 and its test)

**From:** Reviewer (Claude Opus, not the Sonnet author)  **To:** Manager  **Date:** 2026-11-23
**Brief:** `handoffs/2026-11-22-reviewer-dice-phase-c2-turn-plan-table.md`
**Under review:** `supabase/migrations/20261123000024_dice_turn_plans.sql` (unapplied), `supabase/tests/dice_turn_plans.sql`, Builder note `handoffs/2026-11-22-done-dice-phase-c2-turn-plan-table.md`

**Verdict: CHANGES NEEDED.** Two small fix-now items: the face `12.0` raw 22P02 at migration line 304, and wrong "pre-existing 020 defect" wording in the test and the done note. The design, atomicity, locking, replay and privileges are sound.

## Main DB count line (auth.users|universes|universe_versions|universe_version_private|stories|story_members|dice_rolls|usage_log, dice_turn_plans regclass, last migration)
- Session baseline (00:12:51 CST): `7|13|28|11|4|4|0|41`, dice_turn_plans absent, last migration 20261123000023.
- Before the rolled-back test run (06:21:14 UTC): `7|13|28|11|4|4|0|41||20261123000023`
- After the rolled-back test run (06:21:14 UTC): `7|13|28|11|4|4|0|41||20261123000023`. Unchanged and nothing leaked: the table is still absent.

## Ranked findings

1. **fix-now: migration 024 line 304.** The face cast `(f.value #>> '{}')::integer` turns a JSON number into text and casts the text straight to integer. `12.0` passes the guards on lines 302-304, which test it as numeric, and then fails the cast with a raw `22P02 invalid input syntax for type integer: "12.0"` instead of DR422. Root cause: the guard and the cast go through different types. `dice_json_int` casts through numeric and accepts `20.0` for dice_sides, so a face of `12.0` should behave the same. The failure is still atomic (counts 4/4/4 before and after). Fix: `(f.value #>> '{}')::numeric::integer`. Optional: add a test case `{"faces":[12.0]}`, which should be accepted, or refused as DR422 if the author prefers strictness.
2. **fix-now: test lines 479-480 and 498-499, and done note lines 43 and 45.** The "pre-existing 020 defect / blocks any turn delete" wording is wrong. The Manager's claim is confirmed (details below). A turn delete in a later transaction succeeds: the plan's turn_id is nulled, rolls and events are kept, and the roll's submission_id and turn_id are both nulled. It fails only when the rolls were inserted in the same transaction as the delete. Root cause: PostgreSQL's `RI_FKey_fk_upd_check_required` always re-checks a foreign key on a row inserted by the current transaction. The SET NULL action for `dice_rolls_turn_fkey` fires before the cascade for `submissions_turn_id_fkey`, because RI triggers fire in name order and 128798 sorts before 129053. The set-null update therefore re-checks `submission_id` against a submission the cascade has just deleted. Suggested wording:
   - Test: "Within one transaction a turn delete fails on rolls this transaction inserted (PostgreSQL re-checks foreign keys on rows inserted by the current transaction, and the turn_id set-null fires before the submission cascade). Across transactions it succeeds. The fixture detaches the submissions first only because the whole test is one transaction."
   - Done note: drop "Pre-existing defect" and open question 2. Restate the `delete_chapter` acceptance as "met across transactions; same-transaction only in the fixture". `delete_chapter` across transactions was **not run** (see "not checked").
3. **fix-now (trivial): test line 200.** `... is null is false or true` is always true, so the assertion is a no-op labelled 'noop'. Delete it; line 201 already covers the outsider read.
4. **fix-later or owner-decision: inherited raw 23514 from table checks.** Bad `check_key` ("Bad Key"), `difficulty` ("HARD"), `outcome` ("Win!"), `target` (200000 and -1), `resolution_config` (a string, or 17KB), and `resolution_model` ("D 20") all surface as raw 23514 rather than DR422. All are atomic with nothing stored. `record_dice_roll` (021) behaves the same, so parity holds. The done note discloses only check_key (line 19), and the test covers only check_key (line 371). Question 9 of the brief expects DR422. Either pre-check these in `dice_check_roll_numbers` (shared with 021 only if 021 is also changed) or accept 23514 and list every field in the done note. Owner/Manager choice; it is not a safety issue.
5. **fix-later (job C4): amendment 5, manual receipt intent snapshot.** design.md amendment 5 says an attached manual receipt without a recorded intent snapshot "is refused at lock as unverifiable". Lines 255-266 accept any binding GM check of the turn attached to that submission, with no snapshot check, because the snapshot column and revision flow arrive in C4. C4 must add the check to `commit_dice_turn_plan` (a `create or replace` in its own migration). Record this in the C4 handoff.
6. **fix-later (job C5): amendment 6, audience.** Lines 290-291 read `stories.turn_config -> dice.hiddenAudience` the way 021 does. When C5 adds the audience column, it must update this function as well as `record_dice_roll`. Record this in the C5 handoff.
7. **fix-later (low): concurrent submission delete during commit.** Race 3 gave a raw `23503 dice_rolls_submission_fkey`, no plan stored, atomic. Line 200 (hash) and line 248 (sub_ids) read different READ COMMITTED snapshots, and nothing locks the submissions. There is no client delete policy and no app path that deletes submissions mid-generation, so this is not reachable today. If it ever matters, use `select ... for share` on the turn's submissions before hashing.
8. **fix-later (low): index for the composite FK.** `dice_turn_plans (story_id, turn_id)` references turns, but the only index leading on those columns is the unique `turn_key (turn_id)`. The advisor may report an unindexed foreign key. `dice_rolls_plan_fkey (story_id, plan_id)` with an index on plan_id only follows the same pattern as 020. Advisors were not run (see below).
9. **owner-decision (settled): actor rule.** Any story member, spectators included, may commit or replay, mirroring `claim_moderated_generation`. The Manager has decided "any member", so Builder open question 1 can close.
10. **note (cosmetic):** a non-text `status` in an action entry returns "Roll field status must be text". The JSON helper's message names a roll field although this is an action entry. It is DR422 and atomic. Labels in test line 457 use the raw uuid ("H: visibility for <uuid>") rather than the role name, which makes a failure harder to read.

No deviation from Builder decisions 1-10 found beyond the items above.

## Answers by brief question
1. **Deviations from decisions 1-10:** none material. Decision 9 holds: `to_jsonb(saved)` returns the plan columns (snapshot, hashes, manual_roll_ids) and no roll faces. The listed checks are as the done note describes.
2. **Parity with record_dice_roll (021):** `dice_check_roll_numbers` (106-159) mirrors 021 lines 53-109. It adds two checks: "an automatic roll needs a check" (148-150) and "a submission is required" (154). The E-section parity loop (test 336-361) asserts the same DR422 fragment from both paths for 18 cases. The test passes. Remaining differences: finding 4 (identical 23514 behaviour on both sides) and finding 1 (a JSON-only path with no 021 counterpart).
3. **Atomic one plan per turn:** `for update` on the turn row (line 192), plus the unique `turn_key`. Race 1 (two concurrent commits) gave PASS: one plan, carrying A's input hash, and B returned created=false with A's plan.
4. **Replay:** the stored-plan branch (201-210) never reads candidates. A player replay with all-null candidates at status generating, open, failed and published gave created=false with the same plan and rolls. A spectator replay with garbage candidates gave created=false. An outsider got DR403 on both commit and read. Another story's turn gave DR404. A changed intent gave DR409 on replay.
5. **Locks / submission edit vs commit (race 2):**
   - With `submissions_freeze` enabled, the concurrent edit is refused with "submissions are frozen".
   - With it disabled, the edit lands after the commit and `read` reports `intent_matches=false`, so the edit is detected, not prevented.
   - The guarantee therefore rests on `submissions_freeze` (migration 010, enabled in real DBs) plus the intent hash check at read and generate. This is acceptable and matches amendment 10, under which a refused generation is the intended default.
   - `read` takes no lock (350-370). That is correct for a stable read.
   - On the reviewer's database both triggers are still disabled, verified as `D`.
6. **Manual-check definition / amendment 5:**
   - Definition: `binding and requested_via='gm'` on this story and turn. Lines 256-257 require it to be attached to the named submission. Lines 262-266 refuse an attached binding check whose entry is not manual. `manual_ids` (267-268) also collects unattached GM checks, in creation order.
   - Overrides live in a separate table and do not change `binding`.
   - Amendment 5's snapshot requirement is not implemented (finding 5, C4).
7. **Intent hash:**
   - Deterministic: the same hash twice, a take_as_fact flip and back restores `intent_matches=true`, and the aggregation is ordered by id.
   - Covers: id, content, proposals, take_as_fact.
   - Omits: entity_id, user_id, submitted_at, updated_at, source_creator_poll_id. Leaving these out is acceptable: attribution, timestamps and provenance do not change what the player asked for. Test C (234-238) covers the entity and user exclusions.
   - The empty set hashes `[]` through coalesce.
8. **Security:**
   - All 8 functions are owned by postgres with `search_path=public, pg_temp`.
   - The two public functions are security definers. anon and authenticated have no EXECUTE on any function. service_role has EXECUTE only on commit and read, and the helpers are closed.
   - Table grants: SELECT to authenticated and service_role only. RLS is enabled (not forced, the same as the other tables).
   - The policy uses `(select auth.uid())` and membership via story_members (owner/gm).
   - `to_jsonb` exposes no faces.
   - Observation outside 024: `is_story_member`, `is_story_owner` and `is_story_role` are not executable by authenticated in the main DB. story_members' own select policy calls `is_story_member`, so a client-side select through any story_members-gated policy (dice_rolls as well) needs them. The test grants them inside its transaction (line 451). This is pre-existing and project-wide; not counted against 024.
9. **Hostile JSON:** see the battery below. Every case is atomic: counts were 4/4/4 for every case and at the end. Every case returns DR422 except face `12.0` (22P02, finding 1) and the table-check fields (23514, finding 4).
10. **Assertion mapping (which assertions would fail):**
    - (a) replay validates candidates: 'A: retry with garbage returns the first plan' (191-193), 'A: retry with different rolls' (194-195, no_check snapshot plus rolls, which would raise "no automatic entry"), and 'C: commit still returns the plan' (239, null candidates).
    - (b) the hash drops take_as_fact: 'C: take-as-fact is part of the intent' (247-248), and only that one.
    - (c) a failure on the last roll leaves the plan: 'F: last roll bad' (375-376, via `rf`'s REFUSAL CHANGED STATE check) and 'F: nothing left for the story' (377-379). Every per-roll `rf` refusal would trip the same check: the E loop commit cases (360) and lines 363-371.
    - (d) service_role can insert: 'service_role is select-only' (158-162) and 'service_role insert' (437-438).
    - (e) a player can select: 'H: visibility for <player uuid>' (452-457). A spectator select would trip the same assertion with the spectator uuid.
    - Lifecycle comment and done-note wording: see finding 2.
11. **Advisors and rls_coverage:**
    - `rls_coverage.sql` on c2_scratch (024 applied) reported only `Tables without RLS enabled: scratch_ids`. scratch_ids is the reviewer's own fixture table from the race runs, not a migration table. dice_turn_plans passed, and `Append-only constraints OK.`
    - The Builder's run on postgres inside the rolled-back transaction reported `RLS coverage OK`.
    - `supabase db advisors --linked` was **not run**: it targets the hosted project, which the brief forbids.

## Commands and results (run)
All scratch work was on database `c2_scratch` (container `supabase_db_storyforge`) with 024 applied and both moderation triggers disabled (re-verified `D|D` at the end). Scripts are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\c2\`.

- **Hostile battery:** `docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -X -q -t -A -U postgres -d c2_scratch < hostile.sql`. Each case goes through `rv.try`, which records plans/rolls/events counts before and after.
  - DR422:
    - action entry as a number, null or nested array
    - status as a number
    - submission_id garbage
    - format `"1"`
    - roll element null or a number
    - dice_count `"1"` or `1e400`
    - dice_sides `20.5`
    - faces `1e400`, `3.5`, `1e10`, `"12"`, null or `[[12]]` ("A face is outside 1..sides")
    - faces as an object, 101 faces, modifiers as a string ("Dice bounds refused")
    - die_sum int-max with constant 1000, and total int-max ("Dice sums are inconsistent"; no overflow)
    - hidden `"yes"`
    - entity_id garbage, entity from another story
    - objective of 201 characters, success_count -1
    - 300KB snapshot, 33 rolls
    - another story's submission as an extra or as the only action
    - roll naming another story's submission
    - manual roll_id garbage
    - snapshot as an array or SQL null, rolls as an object
  - Accepted, all reasonable: format `1.0`, dice_sides `20.0`, 100 faces of valid shape, duplicate keys (last wins).
  - Raw 22P02: face `12.0`.
  - Raw 23514: check_key, difficulty, outcome, target 200000 and -1, resolution_config as a string or 17KB, resolution_model "D 20".
  - Counts were 4/4/4 for every case and in the final count line.
- **Race 1** (two psql sessions, A commits and holds, then B commits): one plan, A's input hash; B created=false. PASS.
- **Race 2** (A commits and holds the transaction, B updates a submission's content): with freeze enabled, B was refused "submissions are frozen". With freeze disabled, B landed after A's commit and read showed intent_matches=false.
- **Race 3** (B deletes a submission during A's commit): A failed with 23503 `dice_rolls_submission_fkey`, 0 plans.
- **Replay and intent:** `psql ... -d c2_scratch < replay.sql`. Results as in question 4 and question 7.
- **Turn-delete FK:** `psql ... -d c2_scratch < fk.sql`.
  - RI triggers on turns in firing order: `RI_ConstraintTrigger_a_128798` (RI_FKey_setnull_del, dice_rolls_turn_fkey) before `RI_ConstraintTrigger_a_129053` (RI_FKey_cascade_del, submissions_turn_id_fkey).
  - Same transaction: `same-tx delete FAILED 23503 ... dice_rolls_submission_fkey`.
  - Across transactions: `cross-tx delete OK; plan turn_id null: t, rolls kept: 1, roll submission null: t`.
- **Privileges and indexes:** catalog queries on c2_scratch (pg_proc proconfig/prosecdef/owner, has_function_privilege, has_table_privilege, pg_index). Results as in question 8 and finding 8.
- **rls_coverage:** `docker exec -i supabase_db_storyforge psql -X -q -U postgres -d c2_scratch < supabase/tests/rls_coverage.sql`. Result as in question 11.
- **Main DB, rolled back:** `(echo 'begin;'; cat supabase/migrations/20261123000024_dice_turn_plans.sql; cat supabase/tests/dice_turn_plans.sql) | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -q -U postgres -d postgres` gave `WARNING: there is already a transaction in progress`, then `NOTICE: dice_turn_plans.sql: all assertions passed`, exit 0. Count lines before and after are above.
- **Main DB, read-only:** helper grants (`is_story_member`, `is_story_owner`, `is_story_role` are not executable by authenticated), and the story_members and dice_rolls policies.

## Read only (not executed)
- Migration 024 in full.
- Test file in full.
- 021 `record_dice_roll` and the 020 table/FK definitions, for parity and FK actions.
- design.md amendments (lines 134-149) and the Phase C job table (C4, C5).
- Builder done note.

## Not checked
- `delete_chapter` of a turn whose plan has an attached automatic roll, across transactions. It needs a chapter fixture; I prepared it in fk.sql but did not run it. The direct turn delete across transactions was confirmed, and `delete_chapter` deletes the turn through the same FKs, so success is expected but not shown.
- `supabase db advisors --linked`: forbidden, because it targets the hosted project.
- The other test files (`dice_resolution.sql`, `dice_universe_config.sql`, `delete_chapter.sql`) were not re-run by me. The Builder reports them passing.
- App-side callers. None exist yet for these functions, so the gateway/TypeScript use of `created`, `intent_matches` and the DR codes was not reviewed.

## Open questions for the owner or Manager
1. Finding 4: pre-check the table-constrained fields so they return DR422 (and do the same in 021 for parity), or accept 23514 and document every field?
2. Findings 5 and 6: confirm the C4 and C5 handoffs will each include the required `commit_dice_turn_plan` update.
