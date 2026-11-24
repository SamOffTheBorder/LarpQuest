# Done note: review of dice roll system Phase B part 1 (schema, record and override functions)

**From:** Reviewer (Claude Opus subagent, not the author)  **To:** Manager  **Date:** 2026-11-22
**Brief:** `handoffs/2026-11-22-reviewer-dice-phase-b1-schema.md`
**Reviewed:** `supabase/migrations/20261123000020_dice_resolution.sql` (399 lines), `supabase/tests/dice_resolution.sql`, the dice-table addition in `supabase/tests/rls_coverage.sql`, and the dice entries in `apps/web/src/lib/supabase/database.types.ts`

Nothing in the project was edited. Every database run was a single `begin; <migration>; <test or probe>; rollback;` piped into `docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1`. `creator_poll_services.sql` was not run. `.env*.local` files were not read.

## Summary

The migration holds up well. Authorization, turn locking, the hidden-roll read rules and the lifecycle amendment (story cascade, set null for everything else) work as the amendments describe. I verified the lifecycle against real deletes. The changes I am asking for are a test suite that misses several rules, a modifier bound that is ten times looser than design D1, and spec, design and task text that still describe the superseded RESTRICT, trigger and four-table design.

## Findings, ranked

### F1. fix-now (tests): several rules can be removed without the test noticing
Mutation run: 39 mutations, 33 caught, 6 missed (output below). The gaps that matter:
- **Face sum.** Removing `face_sum <> p_die_sum` (migration L271) goes unnoticed (M01). No test passes faces that disagree with `die_sum`, and no table constraint backs the rule up, so this check is the only protection.
- **Submission from another turn.** Removing ` and turn_id = p_turn_id` from the submission lookup (L309) goes unnoticed (M09). The rule is described in a comment and never tested.
- **Turn limit for GM-requested rolls.** If the limit counted only free rolls (L314, M39), the test would still pass, because it only exercises the limit with player free rolls.
- **Free rolls.** Removing the free-roll binding and grade refusal (L290, M33) goes unnoticed. Binding stays blocked by the `free_shape` table check, but a free roll carrying `success_count` would be stored.
- **Weak events read check.** At test L416, the events read for members compares a count against the same count read as the same role, so it can never fail. Only the outsider = 0 case actually checks anything. Removing the member filter from the events policy (M38) is effectively an equivalent mutation, because the `story_members` subquery is itself filtered by RLS. Still, a fixed expected count would make the matrix honest.
- **Dead code in the test.** L236 is dead. L440 computes `denied` but never asserts it.
- **Untested comment.** The comment near L487 ("binding survives submission delete") has no test under it.
- **Amendment 1 paths not exercised.** The test never runs `delete_chapter` with rolls attached, and never deletes the account of a GM who authored an override. My probe2 shows both work (output below). They should be regression tests because the amendment names them.
- **Mutations caught for adjacent reasons.** M11, M24 and M35 were caught only because a table constraint (unique index or check, 23505/23514) also fires, not because a test targets the function check. Defense in depth holds, so this is informational.
- **Equivalent mutation.** M04 (dropping `p_binding` from the player refusal) is equivalent: the refusals at L290 and L293 cover it.

### F2. fix-now (bound) plus owner-decision (contents check): `modifier_total` is bounded to ±1000, but D1 implies a much tighter limit
- Migration L79 (table check) and L261 (function check) accept `modifier_total` in -1000..1000. Design D1 bounds each modifier contribution to [-100, 100]. Phase A `dice-notation.ts` L31 bounds the notation constant to ±1000.
- The only consistency rule in SQL is "empty `modifiers` means `modifier_total = 0`" (L272).
- **Probe A, run:** a GM check with `modifier_total = 900`, `modifiers = [{value: 1}]` and `total = 903` was ACCEPTED.
- A full "sum of `modifiers[].value` equals `modifier_total`" check is **not** valid in SQL. For `dice_pool` the modifier changes the dice count, so `modifier_total` is 0 while `modifiers` is non-empty (`resolution-models.ts`).
- **Recommendation:**
  - Align the bound with D1, or document why ±1000 is right (it would be right if the notation constant is meant to land here).
  - Leave the contents check to the TypeScript caller. The owner or Manager should confirm that SQL trusts the caller on this.

### F3. owner-decision (low risk, service-only callers): fields the functions trust from the caller
- `resolution_snapshot`, `outcome`, `difficulty` and `success_count` are stored as given. A graded check can be recorded on a story whose `resolution_model` is null ("none").
- A player free roll can carry an `objective` and a `resolution_snapshot` (**probe B, run: ACCEPTED**). D2 implies free rolls carry neither.
- `p_input_hash` is passed in rather than computed (the builder chose this deliberately, see the done note).
- `turn_number` (from the turn row, probe E), `requested_via` and `hidden_audience` (from `turn_config`; an invalid value falls back to `gm_only`, probe D) are derived correctly.
- All of these are reachable only through `service_role`, so the risk is a buggy server caller, not a malicious client. Decide whether to add cheap SQL refusals:
  - no snapshot or objective on free rolls
  - no outcome when the story model is null

### F4. fix-now (docs and task text): the spec, design and tasks still describe the superseded design
- `openspec/changes/dice-roll-system/specs/dice-resolution/spec.md` L49 names four tables, including `dice_turn_plans`, and says "UPDATE/DELETE MUST be rejected even on service write paths; FKs MUST prevent parent deletion". L57 says "append-only enforcement or RESTRICT FKs reject the operation".
- `design.md` D3 L66 still says append-only triggers and "FK delete action RESTRICT, never CASCADE or SET NULL". L106 (trade-off) and L111 (migration plan: "append-only triggers") say the same.
- The Manager amendments say these would be folded into the older text (design L125-127), and that has not happened.
- `tasks.md` L12 and L13 (2.1, 2.2) are ticked, but their text still says "four audit tables", "RESTRICT lifecycle" and "append-only triggers". Either reword them to match the amendments or note the amendment beside the tick.
- **Related owner-decision:** `grant all on dice_* to service_role` (migration L184-186) matches `entity_history` and amendment 2 (append-only by grants). **Probe I, run:** as `service_role`, UPDATE of a roll, a rewrite of `faces`/`die_sum`/`total`, and DELETE of events were all ACCEPTED. Narrowing the grant to `select, insert` would make "corrections are new rows" true at the database level, at no cost to current code paths: no service path updates or deletes these rows, and the cascades and set-null actions run as the FK owner, not as the caller.

### F5. owner-decision (low): `set_story_resolution` can race a turn lock
At migration L207, the live-turn check is a plain `exists (select 1 from turns ...)` with no row lock. A settings change committed concurrently with the transaction that locks a turn could slip through, and the locked turn would then run under the new model. Fix: `select ... for update` on the story's live turn rows, or lock the `stories` row in both the settings path and the turn-lock path. **Probe G, run:** the non-concurrent case is refused correctly with DR409. The race was assessed by reading only (see "Not run").

### F6. low (fix-now or note, Manager's call): edge cases in replay
- **Replay ignores the turn.** The replay lookup is by `(story_id, request_key)` (L248-252), not by turn. **Probe C2, run:** the same key and the same hash sent for a different (published) turn were ACCEPTED, and the turn-1 row came back. With a different hash the call is refused correctly with DR409 (probe C). Either add `turn_id` to the replay match or document that keys are story-scoped.
- **Demoted GM.** The replay runs after the role check (L242-246) but returns the saved row as is. A GM demoted to player who replays their own hidden roll's key gets the hidden row back. This is narrow, because it is their own request.
- **Raw unique violation.** Two concurrent calls with the same key on *different* turns take different turn locks, so the loser surfaces a raw 23505 from the unique index instead of DR409. This was assessed by reading. Within one turn, the turn `FOR UPDATE` serializes the calls correctly.

### F7. minor (fix-now, types): `set_story_resolution` Args are non-nullable
At `database.types.ts` L2326-2328, `p_model: string` and `p_config: Json` are non-null, but the SQL accepts `(null, null)` to clear the settings. Make both `string | null` and `Json | null`, or the app's "reset to none" call will need a cast. Every other dice table and function type matches the migration (table types L81-330; the `stories` and `universe_versions` columns; `record_dice_roll`; `record_dice_override`).

## Answers to the brief's questions

1. **Settings guard.**
   - The trigger allowlist (L42: `postgres`, `service_role`, `supabase_admin`) is sound. Every existing `stories` insert path (story creation, the universe and fork functions, imports) leaves the two columns at their null default, which passes the insert branch. App-side updates never write them. Account deletion only nulls `owner_id`, which the guard ignores. No path can fail, and authenticated PostgREST cannot bypass the guard.
   - A role list is acceptable. A simpler option would be a column-level `revoke update (resolution_model, resolution_config) on stories from authenticated`, but the trigger also covers INSERT, so I would keep it.
   - `set_story_resolution` enforces owner or GM (L201), a standalone story (L204) and no live turn (L207). Probe G showed a locked turn is refused. The only weakness is the race in F5.
2. **Recording.**
   - Every refusal in decision 7 is present.
   - The turn row is locked `FOR UPDATE` (L239) before any dependent check.
   - A player cannot record a graded, binding, hidden, submission-linked or modified roll (L290-299, L296-297). The mutations confirm it, except where noted in F1.
   - The limit, the replay and the binding check are serialized per turn by the lock. Idempotency across turns: see F6.
   - The replay is answered after authorization and before the open-status check. That is acceptable, because replaying a closed turn's key returns the caller's own row.
   - Derived versus trusted fields: see F3. The builder took `turn_number` and the audience from the row, not from the caller, which is correct.
3. **Override.** All of these were confirmed by running probes H1-H4 and the mutations (M20-M26 caught):
   - owner or GM only (L360)
   - open or failed turn only (L363)
   - graded rolls only (L364; H3: a free roll gets DR409)
   - reason length 1-500 (L366)
   - stale-head check (L373-378; H2: DR409)
   - cross-story ids refused (H4: DR404)
   - the event written in the same statement block
   - faces and totals untouched

   A linear chain under concurrency is backed by the unique chain index (L138) as well as the head check. I assessed the chain by reading; M26, the non-unique index, was caught.
4. **Reading.**
   - The builder's matrix (test L400-421) passes for non-member, spectator, player, other player, GM, owner and anon.
   - A hidden `gm_only` roll and its override rows are visible only to owner and GM.
   - Events expose only markers and the override `public_reason`, which is public by D3/D6 design. They carry no notation, faces, totals, tier, grade, objective, entity or submission.
   - The events policy depends on `story_members` RLS through its subquery. That is correct today; see the F1 note on the weak assertion.
5. **Lifecycle.** All verified by running probe2 with `set constraints all immediate` after each step:
   - The chapter delete and orphan turn delete succeed. Rolls are kept with `turn_id` and `submission_id` nulled and `turn_number` intact. Overrides and events are kept.
   - An entity delete nulls `entity_id` on rolls.
   - Account deletes of a GM override author, the owner and the player all succeed and null the actor columns.
   - A story delete leaves zero dice rows.
   - **The deferred keys are not needed:** the same probe and the builder's test pass identically on a copy with all five `deferrable initially deferred` clauses removed. They are harmless, and I would keep or drop them at the builder's preference.
6. **Append-only.**
   - No client write grant or policy exists.
   - `rls_coverage.sql` L61 adds the three tables to the append-only list. The same file also has an unrelated `creator_poll_votes` exclusion from the other job.
   - For `grant all` to `service_role`, see F4.
7. **Constraint 1.** No list of model slugs, genres or media types appears in SQL. `resolution_model` is shape-checked only.
8. **The builder's choices.**
   - Deriving `requested_via` is good.
   - The explicit modifier total is fine, subject to F2.
   - Passing the hash in is acceptable (F3).
   - Replaying before the open check is acceptable (Q2).
   - Dropping the `binding_shape` check is fine: `free_shape` and the function cover it.
   - The chain index is good.
   - Disabling `turns_moderation_protection` in the test hides no conflict, because the dice functions never update `turns` (they only `SELECT ... FOR UPDATE`).
9. **Tests.** The roles and refusals are real. For the gaps and the wrongly attributed catches, see F1.
10. **Types, ticks and the design note.**
    - Types match, except for F7.
    - The 2.1-2.3 ticks are accurate in substance, but their wording is stale (F4).
    - The design note has not been updated (F4).

## What was RUN (real output)

- **Baseline** (migration + `dice_resolution.sql`, rolled back): `dice_resolution.sql: all checks passed`, exit 0.
- **probe1** (`scratchpad/probe1.sql`), relevant notices:
  - `PROBE A gm check with modifier_total 900 but modifiers [value 1], story model none, no snapshot => ACCEPTED`
  - `PROBE B player free roll carrying objective and a resolution snapshot => ACCEPTED`
  - `PROBE C same request key, other turn, changed hash => DR409`
  - `PROBE C2 same request key and hash, other turn => ACCEPTED` (returned the turn-1 row)
  - `D audience stored: gm_only` (invalid `hiddenAudience` falls back)
  - `E turn_number of kA: 1`
  - `PROBE F1 gm binding check => ACCEPTED`; `PROBE F2 second binding (reroll attempt) => DR409`
  - `PROBE G settings while turn locked => DR409`
  - `PROBE H1 => ACCEPTED`; `H2 stale head => DR409`; `H3 override free roll => DR409`; `H4 other story id => DR404`
  - `PROBE I1 service_role update roll => ACCEPTED`; `I2 service_role rewrite faces => ACCEPTED`; `I3 service_role delete events => ACCEPTED`
- **probe2 lifecycle** (`scratchpad/probe2.sql`):
  - `SETUP rolls=3 overrides=2 events=5`
  - `delete_chapter` returned `(0,0)`
  - `AFTER delete_chapter: turn t1 exists=f, rolls=3 (turn_id null=3, submission null=3, turn_number=1), overrides=2, events=5 (turn null=5)`
  - `AFTER entity delete: rolls with entity=0, rolls=3`
  - `AFTER account deletes: story exists=t owner_id=<NULL>, rolls=3 (requested_by null=3), overrides=2 (actor null=2), events=5 (actor null=5)`
  - `AFTER story delete: rolls=0 overrides=0 events=0`
- **probe2 plus the builder's test on a copy without the deferrable keys** (`scratchpad/m_nodefer.sql`): identical notices; `all checks passed`.
- **Mutations** (`scratchpad/mutate.sh`, `scratchpad/mutations.txt`, each against a scratch copy, rolled back): 39 run, 33 caught.
  - MISSED: M01 (face-sum check), M04 (equivalent), M09 (submission same-turn filter), M33 (free-roll binding/grade check), M38 (events policy; effectively equivalent), M39 (limit counts only free rolls).
  - Caught by an adjacent table constraint rather than a targeted test: M11 (23505), M24 and M35 (23514).
- **`npm run typecheck`** (apps/web): exit 0.
- **Database afterwards:** `stories` = 4 rows; dice tables = 0; dice functions = 0; `resolution_*` columns on `stories` = 0.

All scratch files are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`.

## What was READ only (not run)

- **Concurrency** (F5, F6, the override chain under load, the limit race). An uncommitted migration is invisible to a second session, and committing it is forbidden, so no two-session test was possible. The conclusions come from the lock order: turn `FOR UPDATE` at L239, then replay, limit and binding checks, plus the unique indexes at L116 and L138.
- The existing `stories` write paths for Q1 (creation and universe functions, imports, account deletion, app settings writes).
- The spec, design and task text (F4).
- The type comparison (F7), backed by the typecheck pass.
- The Manager's run of the fourteen existing SQL tests. I did not repeat it.

## Not run, and why

- Live concurrency tests: see above.
- `supabase db advisors`: it needs the migration applied or linked, and applying it is out of scope.
- `creator_poll_services.sql`: excluded by the brief.

## Open questions for the owner

1. F2: should the `modifier_total` bound follow D1 (±100 per modifier) or the notation constant (±1000), and should SQL trust the caller on the modifier contents?
2. F3: should SQL refuse an objective or snapshot on free rolls, and outcomes on stories with no resolution model?
3. F4: should `service_role` be narrowed to `select, insert` on the dice tables?
4. F5: should `set_story_resolution` take a lock?

Verdict: CHANGES NEEDED

## Re-review 1 (2026-11-22, Reviewer: Claude Opus 5.5)

**Scope.** I re-reviewed round 2:
- the migration `supabase/migrations/20261123000020_dice_resolution.sql` (edited in place, not applied);
- the test `supabase/tests/dice_resolution.sql`;
- the dice entries of `apps/web/src/lib/supabase/database.types.ts`;
- the openspec change `dice-roll-system`.

Every run put the migration and the test or probe in one transaction that ended in rollback. Line numbers below are round-2 migration lines unless they say test.

### Status per finding

- **F1 (test coverage): CLOSED.**
  - Caught now: M01, M09, M33a-g, M35a-c and M39 are caught by targeted tests. M11 and M24 are caught by a message or SQLSTATE assertion.
  - Still missed: M33h (only the modifier total changed). It is an equivalent mutant, because the sums rule at L289-292 refuses the same input.
  - The new section 8 regressions cover service-role deletes and `delete_chapter` with rolls attached.
  - **Rules whose removal still goes unnoticed:**
    - the table checks `dice_rolls_nocheck_shape`, `dice_rolls_free_shape`, `dice_rolls_check_shape`, the `modifier_total` bound and the `modifiers` length bound (L79, L81-82, L107-113). The function refuses first, so no test reaches them.
    - the `for update` on stories at L203 (mutation F5-storylock).
  - The table checks matter only for direct service inserts (N2).
- **F2 (bounds): CLOSED.** The function and the table both bound `modifier_total` to -100..100 and the list to 8 entries / 8192 bytes. Mutations F-modbound-fn and F-modlist-fn are caught.
- **F3 (no-check rolls carry nothing but dice): CLOSED.**
  - The rule is in the function (L315-318) and in the table (L109, L111-113).
  - Ran:
    - a hidden GM roll with no check key gives `DR422 A roll without a check carries nothing but dice`;
    - a direct `service_role` insert with `success_count` and no check key gives `23514 dice_rolls_nocheck_shape`;
    - a free roll carrying a check gives `23514 dice_rolls_free_shape`.
  - Legitimate rolls still pass (Q6).
- **F4 (docs and grants): CLOSED.**
  - The spec, design and tasks agree: three tables, append-only through grants, `on delete set null`, no RESTRICT, not deferrable.
  - Grants are SELECT and INSERT only for `service_role` (L188, L191). The functions keep EXECUTE (L415-424).
  - `openspec validate` is clean, and every scenario uses four hashtags.
- **F5 (race between settings changes and turn locks): race CLOSED, but the fix introduces a deadlock (N1).**
  - L214 locks every unpublished turn in id order, and L215 refuses while a turn is live. A concurrent `record_dice_roll`, which locks the turn at L247, therefore either finishes first or sees the new settings.
  - The test's static `prosrc` order check catches removal of the turn lock and of the live check, but not removal of the story lock.
- **F6 (replay edge cases): CLOSED.**
  - Replay is now authorised: a non-GM gets DR403 (L264-266) and the turn must match (L261).
  - Mutations R-replayauth, R-crossturn and R-actor are all caught.
  - The `unique_violation` handler (L346-360) is caught by mutation U-handler.
- **F7 (types): CLOSED.**
  - `set_story_resolution` Args at `database.types.ts` L2326-2329 read `p_model: string | null; p_config: Json | null`.
  - The `record_dice_roll` and `record_dice_override` entries match the signatures.

### Answers to the coordinator's questions

1. **Mutations.** See F1 and the RUN table below.

2. **`service_role` limited to SELECT and INSERT.**
   - *(RAN)* All three functions are `security definer` and owned by `postgres`; the guard trigger function is not security definer. All the tables are owned by `postgres`. Called as `service_role`, all three functions succeed:
     - `set_story_resolution` returns `threshold`;
     - a GM binding hidden check with modifiers, objective and snapshot returns `gm|t|t|3`;
     - a player free roll and a GM free roll both return `free`;
     - an override returns `failure`.
   - *(RAN)* Referential actions run as the table owner, so the set-null actions do not need UPDATE grants. The test's section 8a (service-role deletes of a submission, an entity, a turn, an account and a story) passes in the baseline.
   - **Account delete the app's way.**
     - *(READ)* `apps/web/src/lib/engine/account-deletion.ts` L104 calls `supabase.auth.admin.deleteUser`, and GoTrue runs that as `supabase_auth_admin`.
     - *(RAN)* As `supabase_auth_admin`, deleting a GM who had requested two rolls and authored an override succeeded. Afterwards 2 rolls, 1 override and 3 events had a null author.
   - *(READ)* No code in `apps/web/src` touches the dice tables or functions outside `database.types.ts`. Nothing there needs UPDATE or DELETE.

3. **No deferral.**
   - *(RAN)* Deleting a turn as `service_role` fails when its rolls and submission were created in the same transaction and the submission was not deleted first: `23503 insert or update on table "dice_rolls" violates foreign key constraint "dice_rolls_submission_fkey"`.
   - *(READ)* Committed rows are safe. Postgres re-checks an FK whose key columns did not change only when the old row version was inserted by the current transaction (`RI_FKey_fk_upd_check_required`). For a committed roll:
     - the turn's set-null leaves `(story_id, submission_id)` unchanged, so the check is skipped;
     - the later submission set-null nulls the column, which passes under MATCH SIMPLE.
   - No production path inserts a roll and deletes its turn in one transaction. Rolls come from their own RPC.
   - I could not prove the committed case here, because committing is forbidden.
   - Test L629 already notes that the failure is a test-only effect.
   - Recommendation: keep the FKs non-deferrable.

4. **F5 locks.** The race is closed, but there is deadlock risk: N1.

5. **The handler.** It catches any unique violation on the `dice_rolls` insert. It does not hide real faults:
   - The only constraints an insert can realistically hit are `dice_rolls_request_key` (L103) and the binding index (L120-121).
   - The primary key and `(story_id, id)` come from `gen_random_uuid()`.
   - The events insert is outside the block.
   - So the message "Request key or binding already used" is accurate. See N3 for a test-fidelity nit.

6. **Shape checks.** `dice_rolls_free_shape` and `dice_rolls_nocheck_shape` are correct and match the function (L109 and L111-113 against L315-318 and L343).
   - *(RAN)* They do not block a legitimate GM check or free roll (the probes in Q2).
   - Refusing a hidden GM roll with no check key matches design L88: hidden applies only to configured checks.

7. **Spec, design and tasks.**
   - They are consistent.
   - The scenario-hashtag grep is clean (dice-resolution has 21 scenarios).
   - *(RAN)* `npx openspec validate dice-roll-system` printed `Change 'dice-roll-system' is valid` and exited 0.

8. **New findings.** N1-N3, below.

### New findings, ranked

**N1. Fix-now (medium): `set_story_resolution` can deadlock with dice rolls and player submissions.**
- **Where:** migration L203, `select * into s from stories where id = p_story_id for update;`, followed at L214 by locking the unpublished turns.
- **The conflict:** two paths take the same locks in the opposite order:
  - `record_dice_roll` locks the turn FOR UPDATE (L247), and its insert into `dice_rolls` then takes FOR KEY SHARE on the story row through the FK;
  - a player submission on an open turn locks the turn through `guard_frozen_submission`, read in `20261123000010_moderation_completion.sql` and later. The `submissions` FK then takes KEY SHARE on the story.
- **Effect:** FOR UPDATE conflicts with KEY SHARE. An owner changing dice settings while a player rolls or submits can abort one of the two transactions with 40P01.
- **RAN** (two psql sessions, row locks only, both rolled back):
  - Session A locked the story FOR UPDATE, then the turn FOR UPDATE.
  - Session B locked the turn FOR UPDATE, then the story FOR KEY SHARE.
  - Result: `ERROR: deadlock detected ... while locking tuple (0,11) in relation "turns"`.
  - With A's story lock changed to FOR NO KEY UPDATE, both sessions completed.
- **Fix:**
  - Change L203 to `for no key update`. The UPDATE at L218 changes no key column, and NO KEY UPDATE still serialises concurrent settings changes.
  - Extend the test's `prosrc` order check to require it. That also makes the missed F5-storylock mutation catchable.

**N2. Owner decision (low): the INSERT grant lets a server bypass every rule that lives only in the function.**
- *(RAN)* A direct `service_role` insert with `faces {3}` and `die_sum 20` was accepted.
- No table check backs up the face-sum, role, limit, replay or turn-state rules. The shape rules are backed by the table (F3).
- No app code inserts directly, and the functions are security definer owned by `postgres`. Revoking INSERT from `service_role` therefore costs nothing today and makes the functions the only write path.
- The alternative is to keep INSERT and accept the gap. A face-sum CHECK would need an immutable helper function.
- If INSERT is kept, add raw-insert tests for the table checks (the unnoticed T- mutations in F1).

**N3. Fix-now (low, test fidelity): the race test collides on the primary key, not the request key.**
- **Where:** test L400-404. `pg_temp.race()` inserts `(new).*`, so the copy has the same `id`.
- **What happens:** the 23505 comes from `dice_rolls_pkey`. Mutation U-handler's raw error names `dice_rolls_pkey`.
- The test still proves that the handler maps a unique violation to DR409, but not the request-key case its label names.
- **Fix:** insert the copy with a fresh `id`.

### What was RUN (real output)

- **Baseline** (migration plus test, rolled back): `dice_resolution.sql: all checks passed`, exit 0.
- **Mutation runs:** scratch `mutations2.txt` and `mutate2.sh`, each in a rolled-back transaction.

| Result | Mutations |
|---|---|
| CAUGHT | M01, M09, M11 (message), M24 (expected DR422, got 23514), M33a-g (got 23514 `dice_rolls_nocheck_shape`; caught by `expect_msg`), M35a-c, M39, F-modbound-fn, F-modlist-fn, F5-turnlock, F5-livecheck, R-replayauth, R-crossturn, R-actor, U-handler (raw 23505 on `dice_rolls_pkey`), P-playerrule |
| MISSED | M33h (equivalent mutant), T-nocheck-table, T-freeshape-table, T-checkshape-table, T-modtotal-bound, T-modlist-bound, F5-storylock |

- **Probe** (scratch `probe3.sql`, run as `supabase_admin` with `set role postgres` before the migration, rolled back):
  - Ownership and the `service_role` function calls are as in Q2.
  - The Q6 refusal, the three direct inserts, the auth-admin account delete and the Q3 turn-delete error are as quoted above.
- **Lock demo:** two sessions, rolled back. FOR UPDATE deadlocked; FOR NO KEY UPDATE did not.
- **Validation:** `npx openspec validate dice-roll-system` printed `Change 'dice-roll-system' is valid`.
- **Cleanup check afterwards:**
  - stories: 4;
  - dice relations: 0;
  - dice functions: 0;
  - resolution columns on `stories`: 0;
  - idle-in-transaction sessions: 0.

### What was only READ

- The round-2 migration, the test and the `database.types.ts` entries.
- `account-deletion.ts`.
- The paths that lock a turn on submission.
- The spec, design and tasks text.
- The Postgres RI re-check rule behind the committed-row conclusion in Q3.

### Not run

- No test with committed rows, because committing is forbidden.
- No concurrent run of the real functions, because a second session cannot see an uncommitted migration. The lock demo reproduces the same lock order.
- No `npm test`, typecheck or build. No source changed.

**Re-review 1 verdict: CHANGES NEEDED.** F1-F7 are closed. N1 is a deadlock caused by `for update` on stories at migration L203; the fix is `for no key update`. N2 is an owner decision, and N3 is a small test fix.

## Re-review 2 (2026-11-22, Reviewer: Claude Opus 5.5)

**Scope.** I checked round 3 only:
- the migration (mtime 17:46:09);
- `supabase/tests/dice_resolution.sql` (17:47:49);
- design.md, tasks.md and specs/dice-resolution/spec.md (17:46:15).

Every database run put the migration and the tests or probes inside one transaction that ended in rollback. Nothing was committed.

**Leftovers from the interruption.** I checked before and after all runs. Both times: stories 4, dice relations 0, dice functions 0, resolution columns 0, idle-in-transaction sessions 0. The demo left no locks behind on stories or turns.

### Nothing else changed (ran)

I diffed the full round-2 migration (my re-review 1 `cat -n` copy) against the current file. Only two hunks:

```
190,191c190,192  grant select, insert ... to service_role  ->  grant select ... to service_role  (+ comment)
203c204,207      for update  ->  for no key update  (+ 3-line comment)
```

Files changed since re-review 1 (17:45), outside the creator mode files that other jobs own:
- the migration;
- the dice test file;
- design.md, tasks.md and spec.md.

`database.types.ts` is at 17:32, before re-review 1, so it did not change in round 3. No other dice source changed.

### Baseline (ran)

Migration plus tests in one rolled-back transaction: `NOTICE: dice_resolution.sql: all checks passed`, exit 0.

### N1: deadlock (ran). Closed

The migration code is right:
- L207 is `select * into s from stories where id = p_story_id for no key update;`
- L218 is the turn lock: `... status <> 'published' order by id for update`.
- The test's source-order check at L176-181 needs both of these, plus the order check before the live-turn test.

**Two-session demo.** I ran it on the existing story `61eb...` and its open turn, with row locks only, and both sessions rolled back.
- **Session A** follows the roll and submission path: the turn `for update`, then `for key share` on the story, which is the lock an FK check takes.
- **Session B** runs the statements at L207 and L218 exactly as written: the story lock, then the unpublished turns `order by id for update`.

I could not run the real function text in two sessions. Loading the migration takes ACCESS EXCLUSIVE on `stories`, so session A would block on the DDL itself, not on the row locks.

```
== no key update
A turn locked|01:10:32.51   A story key-share|01:10:34.41   A rollback|01:10:36.44
B story locked no key update|01:10:33.26   B turns locked|01:10:36.44|1
== update (control: the round-2 text)
A turn locked|01:10:36.65
ERROR:  deadlock detected ... CONTEXT: while locking tuple (0,2) in relation "stories"
B story locked update|01:10:37.39   B turns locked|01:10:39.54|1
```

- **No deadlock.** With `no key update`, A's key-share is granted at once while B holds the story.
- **F5 race still closed.** B waits on the turn lock from 33.26 until A rolls back at 36.44. A turn lock that is running therefore either finishes before the settings change or makes it wait.
- **Control.** With the round-2 `for update`, the same sequence deadlocks.

### N2: select-only grants (ran). Closed

I loaded the migration as postgres (connected as supabase_admin, then `set role postgres`) and ran a probe, rolled back.

**Grants on the three tables:**
- `authenticated`: SELECT.
- `service_role`: SELECT.
- `postgres`: all privileges.
- No other grantee.

**Direct inserts as service_role** are refused on every table:
```
DIRECT svc insert dice_rolls: 42501 permission denied for table dice_rolls
DIRECT svc insert dice_roll_overrides: 42501 permission denied for table dice_roll_overrides
DIRECT svc insert dice_roll_events: 42501 permission denied for table dice_roll_events
```

**The three functions as service_role** all succeed:
- set_story_resolution returned `threshold`.
- A GM binding hidden check returned `gm|t|t|3`.
- A player free roll and a GM free roll both returned `free`.
- The override returned `failure`.

**Deletes all succeed:**
- Account, as supabase_auth_admin the way GoTrue does it: OK. Authors were nulled (rolls 2, overrides 1, events 3).
- Submission and entity, as service_role: OK. All 3 rolls kept, with submission_id and entity_id null.
- Turn: OK. Rolls 3 and events 4 have turn_id null.
- Story: OK. Afterwards rolls, overrides and events are all 0 (cascade).

Two side notes:
- service_role already holds DELETE on stories, turns, submissions and entities locally. So the temporary `grant delete` in test 8a (L714) and in my probe changes nothing.
- The test's own checks cover the same ground: the static `has_table_privilege` checks (L145-155), the refusals for INSERT, UPDATE, DELETE and TRUNCATE (L627-638), and the functions called as service_role (L451-455). All of them pass.

### N3: race triggers answered for the reason the label names (ran). Closed

- `race` (L417) now inserts the competing row with a fresh `id`.
- `race2` (L426) inserts with a fresh id and another request key, so the only clash left is the binding index.

With the `unique_violation` handler disabled in a scratch copy, the raw errors are:
```
EXPECTED DR409 (already used) GOT 23505 (duplicate key value violates unique constraint "dice_rolls_request_key") FOR: unique collision on the request key
EXPECTED DR409 (already used) GOT 23505 (duplicate key value violates unique constraint "dice_rolls_one_binding_per_submission") FOR: unique collision on the one binding check per submission
```

To get the second error, I removed the first race block from a scratch copy of the test. With the handler restored, both cases return DR409 through the handler (baseline passes).

### Raw-insert table-check tests and mutation run (ran)

Each mutation ran on a scratch copy (`rr3_mut.sql`) against the unmodified test, in a rolled-back transaction. Every mutation was caught:

```
nocheck_shape removed: CAUGHT -- RAW INSERT SUCCEEDED: no check, success count
free_shape removed: CAUGHT -- RAW INSERT SUCCEEDED: free roll with a check
check_shape removed: CAUGHT -- RAW INSERT check key without grade hit dice_rolls_free_shape instead of dice_rolls_check_shape
modifier_total bound removed: CAUGHT -- RAW INSERT SUCCEEDED: modifier total 101
modifier_total bound widened to 101: CAUGHT -- RAW INSERT SUCCEEDED: modifier total 101
modifiers length bound removed: CAUGHT -- RAW INSERT SUCCEEDED: nine modifiers
modifiers length bound 9: CAUGHT -- RAW INSERT SUCCEEDED: nine modifiers
modifiers array type removed: CAUGHT -- cannot get array length of a non-array
story lock back to FOR UPDATE: CAUGHT -- set_story_resolution must lock the story and its unpublished turns before the live-turn check
story lock removed: CAUGHT -- (same)
service_role INSERT granted: CAUGHT -- service_role may write: dice_rolls
unique handler removed: CAUGHT -- EXPECTED DR409 (already used) GOT 23505 (... "dice_rolls_request_key") ...
```

Non-blocking notes:
- **check_shape removal is caught only indirectly.** The test row for "check key without grade" is built on a free-roll base, so it also breaks free_shape. The test passes only because Postgres reports check_shape first. Basing that row on `requested_via = 'gm'` would test check_shape on its own.
- **The "modifiers not an array" row.** Once the array type check is removed, the length check raises a non-check error rather than letting the row in. The mutation is still noticed.

### Spec text (read, plus validate ran)

These all say service_role holds SELECT only and that the security definer functions are the only write path:
- design.md L66 and L111;
- tasks.md 2.2;
- spec.md L49.

No wording grants INSERT to service_role.

`npx openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`, exit 0.

One wording nit in spec.md L49: "deleting a story ... with ... the receipt kept" could be read as receipts surviving a story delete. In fact they cascade, as design.md L66 says. Not blocking.

### Ran versus read

- **Ran:** the full migration diff, baseline, the two-session lock demo with a FOR UPDATE control, the N2 probe, the N3 raw-error runs, 12 mutations, openspec validate, and the leftover checks.
- **Read:** the round-3 test sections (L48-60, L170-181, L410-455, L624-640) and the spec, design and task wording.
- **Not run:** npm test, typecheck and build (the build is out of scope by the hard limits).

**Verdict: APPROVE.** N1, N2 and N3 are closed, every mutation was caught and nothing else changed. Two optional nits remain: the check_shape test row's base, and the story-delete wording in spec.md L49.
