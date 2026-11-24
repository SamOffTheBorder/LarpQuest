# Handoff: dice Phase B part 2 follow-ups (small fixes, types, test hardening)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 2.6 (types) and review follow-ups for 2.4, 2.7, 2.8

## Goal
Clear the small items two approving reviews left open, so the dice screens are built on a tidy base. Both parts are accepted; this job must not change any behaviour beyond the items listed.

## Read first
- `handoffs/2026-11-22-done-dice-phase-b2a-services-review.md` (verdict APPROVE): findings F3, F4, F6, F8, F10 and the mutation table
- `handoffs/2026-11-22-done-dice-phase-b2b-universe-config-review.md` (verdict APPROVE): the two P3 follow-ups (types, test hardening)
- `apps/web/src/lib/engine/dice.ts`, `dice.test.ts`; the dice actions in `apps/web/src/app/stories/[storyId]/settings-actions.ts` and their tests; `apps/web/src/lib/supabase/database.types.ts` (the entries named below); `apps/web/src/lib/engine/universes.test.ts`; `supabase/tests/dice_universe_config.sql`, and for style `supabase/tests/gm_only_rule_visibility.sql` (how a test switches role with JWT claims)
- Applied contract: `supabase/migrations/20261123000020` to `…022`

## Manager decisions (binding)
1. **F3, list cost.** `listDiceRolls` reads the caller's role once and loads the events and overrides of all listed rolls with one query each (`.in('roll_id', ids)`), then projects every roll through the existing single projection function. No change to what any role receives: add a test that the projected output for owner, GM, player and spectator is identical before and after for a fixture with a hidden roll, an overridden roll and a plain roll, and a test that pins the number of queries for a list of five rolls (it must not grow with the number of rolls).
2. **F4, ids.** `getDiceRoll` and `listDiceRolls` parse `rollId` and `turnId` with the same uuid schema the write paths use; a malformed id is the typed `invalid` error and no query runs.
3. **F6, test gap.** Assert `p_hidden: false` (and `p_binding: true`) in the arguments of a normal configured check, so forcing every check hidden fails a test.
4. **F8, clearing.** In the resolution settings action, an empty `resolutionModel` field means clear: it calls `setStoryResolution(storyId, actorId, null, null)`. The value `none` keeps its current meaning (stored as a model). Test both, and that an empty model with a non-empty config field is refused as invalid.
5. **F10 and task 2.6, types.** In `database.types.ts`, correct by hand, entry by entry, against the generated reference file at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\gen.types.ts` (generated from the local database after migration 022; its layout differs from the checked-in file, so do not copy it wholesale): the return types of `clone_universe`, `create_universe_with_version`, `publish_universe_version` and `save_universe_version` gain `resolution_model: string` and `resolution_config: Json` where the generated file has them. Then remove any cast in `universes.ts` callers that existed only because of the missing fields, if removing it is a type-only change (if it is not, leave it and say so). If you cannot read the reference file from your sandbox, take the columns from migration 020's `universe_versions` definition and say so. Do not reformat the file; touch only those entries.
6. **Universe test hardening (from the B2b review).** In `universes.test.ts`: the plain publish path publishes a non-`none` model with a config and asserts both reach the RPC arguments; the invalid-settings test asserts the typed error class and that no model call and no RPC happened (spies); the client mock's `select()` honours the selected column list so a read that forgot the two dice columns would fail. In `supabase/tests/dice_universe_config.sql`: the permission cases switch to the `authenticated` role with JWT claims (and `anon`) and call the functions, expecting the permission error, instead of only reading ACL metadata; the fork fixture's source universe has a private row and the test asserts the fork did not copy it while it did copy the dice settings; a publish with an oversized config is refused. You cannot run SQL: write it carefully from the migrations; the Manager runs it and returns any failure.
7. **Stale task wording (F9).** In `openspec/changes/dice-roll-system/tasks.md`, where tasks 2.6, 2.8 and 3.5 say that SQL changes belong in migration 020, add a short parenthesis: 020 is applied and immutable; later SQL goes into a new migration. Tick 2.6 when decision 5 is done. Change no other task text.
8. Nothing else: no new feature, no change to the receipt shape, the request shapes, the error types' names or any function signature the done note of part 2a lists.

## Scope
- **Do:** the files named above; the done note.
- **Do not touch:** `stories.ts`, migrations, `supabase/tests/dice_resolution.sql`, `universes.ts` beyond decision 5's cast removal, `roles.ts`, the model pickers, `performance-profiles.ts`, `gateway.ts`, the entity and world action files (another builder is editing those now: a failure located only there is theirs; report and continue), creator files, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`; from the repository root, `npx --no-install openspec validate dice-roll-system`. No database commands, no registry access, no web app build, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] Each of decisions 1 to 6 has a test; for decisions 1 (query count), 2, 3 and 4 show once that the new test fails against the code before your change.
- [ ] Full suite and typecheck pass (paste totals); spec validates.
- [ ] The SQL test changes are listed case by case for the Manager's run.

## Return format
Write `handoffs/2026-11-22-done-dice-b2-followups.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Round 2 (Manager, 2026-11-22, 7:53 PM): the universe SQL test must roll back by itself
`supabase/tests/dice_universe_config.sql` is one `do` block with no transaction of its own; its header says it relies on a surrounding transaction. Every other test file in `supabase/tests/` that writes fixtures opens with `begin;` and ends with `rollback;`. The Manager ran this file on its own three times today and each run committed its fixtures to the local database (6 test users, 12 universes, 27 versions, 11 private rows). Root cause: a test that is safe only when the caller wraps it, run by a caller (the Manager) who ran all test files the same way.

Do this, and nothing else:
1. Make the file self-contained like the others: `begin;` before the `do` block and `rollback;` after it, and replace the three header comment lines with one that says the file rolls back on its own and how to run it (`psql -v ON_ERROR_STOP=1 -q` with the file on standard input, as for the other tests). It must still work when a caller wraps it in an outer transaction (a nested `begin` only warns; the file's `rollback` then ends the outer transaction too: say so in the comment).
2. Check the fixture users: they are inserted into `auth.users` with emails ending in `@dice-universe.invalid`; keep that pattern (the Manager uses it to find the leaked rows).
3. Read `supabase/tests/rls_coverage.sql`, the only other file without `begin;` and `rollback;`, and state in the done note whether it writes anything (if it is read-only, leave it alone).
4. Append a "Round 2" section to `handoffs/2026-11-22-done-dice-b2-followups.md` with what changed. No test run is needed beyond confirming you changed only that file; the Manager runs it and checks row counts before and after.

Do not delete or change any database rows and do not write cleanup SQL into the test; the leaked rows are the owner's decision.

## Gate
None.
