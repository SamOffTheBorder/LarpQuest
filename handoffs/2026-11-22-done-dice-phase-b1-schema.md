# Done note: dice roll system, Phase B part 1 (schema, recording and override functions)

**By:** Claude Sonnet 5.5 (Builder helper)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-dice-phase-b1-schema.md

## Result
Done: migration, SQL test, types and spec edits are written and pass; one unrelated `npm test` failure is reported below.

## What was done
- Migration `supabase/migrations/20261123000020_dice_resolution.sql` (no begin/commit): settings columns on `universe_versions` and `stories`, a settings guard trigger, three tables with RLS and select policies, grants, three service-only functions.
- SQL test `supabase/tests/dice_resolution.sql` (ends with notice `dice_resolution.sql: all checks passed`).
- `supabase/tests/rls_coverage.sql`: the three tables added to the append-only DELETE-policy list.
- `apps/web/src/lib/supabase/database.types.ts`: three tables, `resolution_model`/`resolution_config` on `stories` (nullable) and `universe_versions` (not null, optional on insert), three function entries. CRLF kept.
- `openspec/changes/dice-roll-system/tasks.md`: file name fixed to `…000020…` everywhere, 2.1, 2.2, 2.3 ticked. `design.md`: note 6 appended under the Manager amendments.

### Functions (all security definer, `search_path = public, pg_temp`, execute revoked from public/anon/authenticated, granted to service_role)
- `set_story_resolution(p_story_id uuid, p_actor_id uuid, p_model text, p_config jsonb) returns stories`
- `record_dice_roll(p_story_id uuid, p_actor_id uuid, p_turn_id uuid, p_request_key text, p_input_hash text, p_dice_count int, p_dice_sides int, p_constant int, p_faces int[], p_die_sum int, p_modifier_total int, p_total int, p_modifiers jsonb, p_entity_id uuid, p_submission_id uuid, p_check_key text, p_objective text, p_difficulty text, p_target int, p_outcome text, p_success_count int, p_binding boolean, p_hidden boolean, p_resolution_model text, p_resolution_config jsonb) returns dice_rolls`
- `record_dice_override(p_story_id uuid, p_actor_id uuid, p_roll_id uuid, p_expected_head uuid, p_replacement_outcome text, p_reason text) returns dice_roll_overrides`
- Errors: SQLSTATE DR403 forbidden, DR404 not found, DR409 conflict or wrong state, DR422 invalid, DR429 limit (20 manual/free rolls per actor per turn).

### Mechanism for the settings columns (decision 6)
A non-definer BEFORE INSERT OR UPDATE trigger `stories_guard_resolution_columns` on `stories` raises 42501 ("Dice settings are changed through the server only") when the two columns change and `current_user` is not postgres, service_role or supabase_admin. Chosen because a table-level UPDATE grant overrides a column-level revoke, so a revoke would not hold. The definer function runs as postgres and passes. The test grants the membership helpers inside the rolled-back transaction, shows the owner's title update still works, and shows every settings update and insert is refused.

### Choices where the brief was open
- Error codes as above. `requested_via` is `gm` when a check key is given, else `free`.
- Explicit `p_modifier_total` parameter; the total check is `total = die_sum + constant + modifier_total`.
- The input hash (sha256, 64 hex) is computed in TypeScript and passed in.
- Idempotent replay is checked after the turn lock and before the open-status check.
- Dropped the `binding_shape` check; player refusals are enforced in the function.
- Linear override chain enforced by a unique index on `(roll_id, coalesce(prior_override_id, zero uuid))`.
- The test disables `turns_moderation_protection` inside its rolled-back transaction to set turn states.

### What TypeScript tasks 2.6 to 2.8 should call
Use the service role for `set_story_resolution`, `record_dice_roll`, `record_dice_override`. Randomness and the hash are made in TypeScript. Never call them with a client key. Read dice data through the server, not directly (see below).

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `dice_resolution.sql` in one rolled-back transaction | pass | `dice_resolution.sql: all checks passed` |
| Existing tests after the migration, same transaction: `rls_coverage`, `delete_chapter`, `delete_orphan_turn`, `creator_viewer_polls`, `gatekeeper_rulings` | pass | all exit 0 |
| Nothing persisted | pass | 0 dice tables and 0 dice functions in the database afterwards |
| `npm run typecheck` (apps/web) | pass | exit 0 |
| `npm test` (apps/web) | fail, unrelated | Test Files 1 failed, 128 passed (129); Tests 1 failed, 1599 passed (1600). Failing: `src/cf-safety.test.ts > documents every schema key and detects a removed key`: `expected [ 'CREATOR_SESSION_SECRET' ] to deeply equal []`. This comes from the creator-mode job's new env key, not from my files. |
| `npx openspec validate dice-roll-system` (repo root) | pass | `Change 'dice-roll-system' is valid`, exit 0. Run from `apps/web` it says "Unknown item". |

Mutation checks (scratch copies of the migration, test in a rolled-back transaction): the test caught a weakened hidden-roll policy, the 20 limit raised, the guard allowlist widened to authenticated, an inverted stale-head check, a widened execute/write grant, and a turn FK changed to plain set null.

## Failed or skipped
- `npm test` has the one unrelated failure above. I did not touch creator or env files.
- Mutations not detected, judged equivalent or harmless: weakening the override select policy (the nested `dice_rolls` RLS still filters); removing `deferrable initially deferred` from several FKs (I could not build a story-delete case that fails without it, so it stays as defense in depth, as in `…015`); changing the events `roll_id` cascade (rolls only go away through a story cascade).
- `npm run build` not run, as instructed. No commit made.

## Questions for the owner
- None blocking. Direct client reads today: `authenticated` cannot execute the membership helpers, so a direct read of the dice tables fails with permission denied and the app must read through the server. With the helpers granted inside the rolled-back test the policies behave as intended: a non-member reads nothing; a player, spectator or other player never reads a `gm_only` hidden roll or its override; owner and GM read everything; `all_members` snapshots are visible to all members; anon is denied; all client writes are denied.

## Review
**Reviewer:** not yet reviewed (code is never reviewed by its author; Codex B or the Manager should review).

## Next
Review of the migration and test by a different agent. Then TypeScript tasks 2.6 to 2.8 (and 2.4's universe create/version/fork half, deliberately not changed here). The Manager applies the migration locally after reading it.

## Round 2 (2026-11-22, Builder: Claude Sonnet 5.5)

Brief: `handoffs/2026-11-22-builder-dice-phase-b1-round2.md`. Migration `20261123000020_dice_resolution.sql` edited in place (never applied). Eight decisions followed as written; nothing skipped except where noted under "Limits".

### Per finding
- **F1 tests.** `supabase/tests/dice_resolution.sql` now has helpers `pg_temp.expect_msg(code, fragment, stmt, label)` and `pg_temp.fr(...)` (free-roll caller). New tests: M01 (consistent total, faces disagree with die sum); M09 (submission from another turn, DR422 "Submission is not in this turn"); M33 per field (objective, success count, binding, hidden, modifiers, modifier total, snapshot), each expecting "nothing but dice"; M35 (outcome, tier, target, key alone, each expecting "together"); M39 (gm2 fills 20 GM check rolls, then the 21st free roll and the 21st check roll both give DR429); M11 and the other binding duplicates assert DR409 with "already has a binding check"; M24 asserts DR422 (not the table check). Events assertion uses a count (`n_ev`) and can fail; `denied` is asserted via a direct call as authenticated; dead `where false` line removed. Regressions: section 8a (service_role deletes of submission, entity, turn, story; deletion of override-author and roll-author accounts; rows kept, author nulled) and 8b (archive_chapter then delete_chapter with rolls attached: rolls survive with turn_id null and turn_number kept; a later override gives DR409). No `set constraints all deferred` remains.
- **F2.** `modifier_total` between -100 and 100; modifiers a JSON array of at most 8 entries; function and table check agree; a comment says the list is not re-added (pool model uses it as dice). Test: +-100 pass, +-101 fail, 8 pass, 9 fail, non-array fail.
- **F3.** A roll without a check key carries only dice, enforced in `record_dice_roll` and by table checks `dice_rolls_free_shape` and `dice_rolls_nocheck_shape`. No model names in SQL. **Note for TypeScript (tasks 2.6 to 2.8): refuse a configured check when the story's resolved dice model does not define that check key; SQL cannot know.**
- **F4.** design.md (D3, Risks, Migration Plan), `specs/dice-resolution/spec.md` (requirement and "Mutation or cascade attempt" scenario) and tasks 2.1, 2.2, 2.5 now say: three tables, lifecycle follows the story, append-only by grants, no RESTRICT, no blocking triggers. Amendments section kept. Grants: line 188 revokes all from public, anon, authenticated and service_role; service_role gets SELECT and INSERT only. Test: static grant check (no UPDATE/DELETE/TRUNCATE), then UPDATE/DELETE/TRUNCATE refused as service_role on each table, and the section 8a deletes succeed.
- **F5.** `set_story_resolution` locks the story row and `turns where story_id = p_story_id and status <> 'published' order by id for update` before the live-turn check. Proved only by a static `prosrc` order check (a real race needs two sessions).
- **F6.** `record_dice_roll`: membership and role first, then replay lookup. Replay needs same actor, turn and hash, else DR409. A non-GM replaying a checked, binding, hidden or submission roll gets DR403. Insert is wrapped in a `unique_violation` handler raising DR409 "Request key or binding already used". Tests: cross-turn replay DR409; demoted, spectator and removed GM replaying a hidden roll DR403; a temporary BEFORE INSERT trigger simulating a race gives DR409 with the "already used" fragment.
- **F7.** `database.types.ts` line 2327: `Args: { p_story_id: string; p_actor_id: string; p_model: string | null; p_config: Json | null }`. Only that line changed.
- **Decision 8.** All five `deferrable initially deferred` clauses removed; column-list `on delete set null (col)` kept; lifecycle tests pass under immediate constraints.

### Mutation results (scratch copies, test in rolled-back transaction; unmutated test passes)
| Mutation | Result |
|---|---|
| M01 faces vs die sum | CAUGHT |
| M09 other-turn submission | CAUGHT |
| M11 binding dup | CAUGHT (message fragment assertion) |
| M24 | CAUGHT (expects DR422, table check 23514 no longer satisfies) |
| M33 a to g (each free-roll field) | CAUGHT, all seven |
| M33h modifier_total only, no list | MISSED: equivalent mutant, a nonzero total with an empty list is also refused by the earlier sums rule (covered by the modtotal case) |
| M35 a to c | CAUGHT |
| M39 limit counting GM rolls | CAUGHT |
| Extra: F6 turn check removed, actor check removed, hidden-replay refusal removed, handler removed (raw 23505) | all CAUGHT |
| Extra: F5 lock removed | CAUGHT by static check only |
| Extra: grant all to service_role | CAUGHT |

### Checks (real results)
- One rolled-back transaction: migration, `dice_resolution.sql` ("dice_resolution.sql: all checks passed"), `rls_coverage`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `creator_viewer_polls`, `gatekeeper_rulings`: exit 0, all pass notices printed. Afterwards 0 dice tables, 0 dice functions, 0 `resolution%` columns on stories.
- `npm run typecheck`: clean, exit 0.
- `npm test` (apps/web): Test Files 129 passed (129); Tests 1634 passed (1634). The earlier `cf-safety.test.ts` / `CREATOR_SESSION_SECRET` failure did not occur this run (env state changed, not touched by me).
- `npx openspec validate dice-roll-system` (repo root): "Change 'dice-roll-system' is valid", exit 0.

### Final signatures
- `record_dice_roll(uuid story, uuid actor, uuid turn, text request_key, text input_hash, integer count, integer sides, integer constant, integer[] faces, integer die_sum, integer modifier_total, integer total, jsonb modifiers, uuid entity, uuid submission, text check_key, text objective, text difficulty, integer target, text outcome, integer success_count, boolean binding, boolean hidden, text resolution_model, jsonb resolution_config)`
- `set_story_resolution(uuid story, uuid actor, text model, jsonb config)`
- `record_dice_override(uuid, uuid, uuid, uuid, text, text)`

### Limits
- F5 is proved by source order only, not by a concurrent run.
- The deletion of override-author and roll-author accounts (`auth.users`) ran as superuser, not as service_role; story, turn, submission and entity deletes ran as service_role.
- Test deletes the t1 submissions before the t1 turn: Postgres re-checks FKs of rows created in the same transaction; a test artifact, not a function behavior.
- Mutation M33h is an equivalent mutant (above).
- No commit, no build, no applied migration.

### Review
Round 2 not yet reviewed; needs a different agent than the author.

## Round 3 (2026-11-22, Builder: Claude Sonnet 5.5)

Migration 020 still unapplied, edited in place; rolled-back transactions only.
- **N1.** `set_story_resolution` locks the story row `for no key update` (comment in the function says why: FOR UPDATE conflicts with the key-share lock rolls and submissions take after locking a turn); turn locks kept. The test's `prosrc` check now requires `from stories where id = p_story_id for no key update` and fails on `... for update`.
- **N2.** `service_role` is SELECT only on the three tables (INSERT revoked). Test: static grants (no INSERT/UPDATE/DELETE/TRUNCATE for service_role), a direct INSERT as service_role refused on each table, and `record_dice_roll`, `record_dice_override` and `set_story_resolution` all succeed called as service_role (test rows removed afterwards). Wording updated in design.md, tasks.md and spec.md (select-only for every non-owner role, functions are the only write path).
- **N3.** The race trigger now inserts the copy with a fresh id, so the request-key collision is what the handler answers (the mutant's raw error now names `dice_rolls_request_key`). A second trigger covers the one-binding-check-per-submission collision (competing row has another request key); both expect DR409 "already used" and no row left behind (the refused request's sub-transaction rolls back the simulated competing row too).
- **Table checks.** `pg_temp.ri` helper does raw inserts as the table owner and asserts the constraint name: nocheck_shape (success count, objective, binding, hidden, modifier total, modifiers, snapshot), free_shape, check_shape (two cases), modifier_total bound (101, -101), modifiers bound (nine entries, non-array).

Mutations (scratch copies, rolled back): all CAUGHT: story lock back to FOR UPDATE, story lock removed, service_role INSERT granted, nocheck_shape / free_shape / check_shape / modifier_total bound / modifiers bound each removed, unique_violation handler removed.

Checks: migration + dice_resolution + rls_coverage + delete_chapter + delete_orphan_turn + archive_restore_chapter + creator_viewer_polls + gatekeeper_rulings in one rolled-back transaction: exit 0, all pass notices. Afterwards 0 dice relations, 0 dice functions, 0 resolution columns on stories. `npm run typecheck` clean. `npx openspec validate dice-roll-system`: valid, exit 0. `npm test` not rerun (no TypeScript changed; round 2 run was 1634/1634).
Limits: the N1 deadlock itself needs two sessions; proved by source check only. Not reviewed.
