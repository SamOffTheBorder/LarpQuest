# Handoff: dice roll system, Phase B part 2: server services and settings

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` tasks 2.6, 2.7, 2.8 and the universe half of 2.4

**Do not start until part 1 is approved and migration `20261123000020` is applied locally.** The Manager dispatches this only then and appends a "Manager note after the part 1 review" at the end of this file. If that note is missing, stop and say so.

## Goal
The server code that turns the part 1 database functions into something the app can use: draw dice safely, record a manual or free roll, record an override, read rolls back without leaking hidden ones, and let a universe version or a standalone story carry its dice settings. No page, no button and no change to turn generation in this part.

## Read first
- `openspec/changes/dice-roll-system/design.md` D1, D2, D3, D6 and the Manager amendments at its end; `specs/dice-resolution/spec.md`; tasks 2.4, 2.6, 2.7, 2.8
- Part 1 and its review: `handoffs/2026-11-22-done-dice-phase-b1-schema.md` (all rounds), `handoffs/2026-11-22-done-dice-phase-b1-schema-review.md`, `supabase/migrations/20261123000020_dice_resolution.sql`, `supabase/tests/dice_resolution.sql`
- Phase A (approved): `apps/web/src/lib/engine/dice-notation.ts`, `resolution-models.ts` and their tests
- `apps/web/src/lib/engine/universes.ts` (create, publish version, fork, reads) and the SQL functions it calls (grep the migrations for the universe create, version and fork functions and every later redefinition, including the ones from `20261122000003` to `…006`); `apps/web/src/lib/engine/stories.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test
- How other server modules use the service-role client and `requireUser` (for example `apps/web/src/lib/creator/polls.ts` and `settings.ts`, approved today)
- `CLAUDE.md` constraints 1, 3, 4, 5, 7

## Manager decisions (binding)
1. **Randomness.** A small server-only adapter draws with `node:crypto.randomInt`. The pure functions from Phase A take an injected draw function; the seeded source exists only in tests and can never come from a request. No `Math.random`. Nothing is drawn until notation, bounds, limits and authorization that can be checked in TypeScript have passed.
2. **`apps/web/src/lib/engine/dice.ts` (new)** exposes: free roll (notation, optional entity), configured check for owner or GM (check key, tier, entity, objective, optional submission, hidden flag), override, and reads. Every function takes the actor id as a parameter; the caller passes the verified signed-in user's id, never request data. The role is read by the database function, not trusted from the caller.
3. **Checks go through the registry.** The story's effective dice model and config are resolved from the pinned universe version, or from the story's own columns when no universe is pinned, or `none`. A configured check is refused in TypeScript when the resolved model does not define that check key (the database cannot know this). Field values are read on the server and snapshotted with the roll as D1 describes; no modifier, outcome or tier is ever accepted from the client. No branch on a model slug outside the registry (constraint 1).
4. **Idempotency.** The client supplies a UUID per request; the request key is built on the server from the actor id and that UUID; the input hash is SHA-256 over a canonical encoding of the request (not of the drawn faces). A lost response followed by a retry returns the original roll, not new dice. Drawn faces from a call that ends in conflict or refusal are discarded and never returned or logged.
5. **Reading.** One projection function decides what a given viewer gets for each roll: the full receipt, or for a hidden roll they may not see only the public event (that a hidden roll happened, when, and any public override reason). Nothing outside that function serialises a roll for a client. Typed errors map the database's refusal codes to safe messages; no database error text reaches a client.
6. **Universe settings (rest of task 2.4).** New migration `supabase/migrations/20261123000022_dice_universe_config.sql` (021 was taken by a fix): the universe create, publish-version and fork functions accept and copy `resolution_model` and `resolution_config`; existing permissions, private-canon rules and first-pin rules are preserved exactly; no old overload stays callable with weaker checks (drop and recreate where the parameters change, repeat the grants). `universes.ts` validates the config with the registry before the call and returns it on reads. Older versions read as `none`.
7. **Story settings (2.8).** Owner or GM can set a standalone story's dice model and config through the part 1 function, and `turn_config.dice.hiddenAudience` (`gm_only` or `all_members`) through the existing settings path. A pinned story's model is read-only. Validation by the registry before any write.
8. No UI in this part. No change to `turns.ts`, `gatekeeper.ts`, `context.ts`, `validator.ts`.

## Scope
- **Do:** the new migration and `supabase/tests/dice_universe_config.sql` (new); `apps/web/src/lib/engine/dice.ts`, `dice.test.ts` (new); `universes.ts`, `universes.test.ts`; `stories.ts`, `stories.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test; `database.types.ts` by hand (your changes only); task checkboxes 2.4, 2.6, 2.7, 2.8.
- **Do not touch:** applied migrations and their tests; `dice-notation.ts` and `resolution-models.ts` except to report a defect; creator mode files; turn generation code; any page or component; `package.json`; `.env.local`, `.env.development.local`. Other jobs work in this repository at the same time: re-read shared files before each edit, change only your own lines, never revert what you did not write.
- **Database:** verify the new migration and its test only inside one transaction that rolls back; never `supabase db reset`, `supabase migration up`, `supabase db push`.
- No network, no model calls, no commits, no `npm run build`.

## Acceptance checks
- [ ] `dice.test.ts`: no draw before validation (count the draws on invalid notation, over-limit, unknown check key, missing field); actor id cannot be supplied by request data; retry with the same client UUID returns the original roll and draws nothing new on the second call when the first response was lost (document what is and is not achievable here); conflict discards faces; hidden roll projection for owner, GM, player, spectator; no database error text in any returned error; a check on a `none` story refused; a check key the model does not define refused.
- [ ] Universe and story tests: config validated before the call; copied on new version and fork; pinned story read-only; older version reads as `none`; `hiddenAudience` set only by owner or GM.
- [ ] SQL test for the new migration: grants and `search_path`; no old overload callable; private-canon and first-pin behaviour unchanged (rerun `gm_only_rule_visibility.sql` after your migration in the same rolled-back transaction).
- [ ] Focused files, full suite, `npm run typecheck` pass (paste totals); `npx openspec validate dice-roll-system` from the repository root exits 0.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b2-services.md` from `~/.agents/templates/done-note.md`: what changed and why, files, tests by name, real check output, function signatures, each choice you made where this brief was open, anything not done as decided, and what the pages in the next part (tasks 3.1 to 3.5) should call.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The Manager applies the migration locally after reading it. The hosted database is changed only with the owner's approval.

## Manager note after the part 1 review (7:15 PM): part 1 is approved, migration 20261123000020 is applied locally. THIS JOB IS PART B2a ONLY.
The gate at the top of this file is cleared. The work in this file is split in two because `apps/web/src/lib/engine/universes.ts` is being edited by another job right now.

**Your job (B2a): decisions 1, 2, 3, 4, 5 and 7 above. Tasks 2.7 and 2.8.**
- Files: `apps/web/src/lib/engine/dice.ts`, `dice.test.ts` (new); `apps/web/src/lib/engine/stories.ts`, `stories.test.ts`; `apps/web/src/app/stories/[storyId]/settings-actions.ts` and its test (only the dice settings actions; other jobs touched this file today, add your lines only).
- **Not your job (B2b, later): decision 6.** Do not write a migration, do not touch `universes.ts`, `universes.test.ts`, `database.types.ts`, or any SQL file. Do not tick 2.4 or 2.6.
- Because `universes.ts` is off limits, resolve a pinned story's dice settings inside `dice.ts` with one small private helper that reads `resolution_model` and `resolution_config` from the story's pinned `universe_versions` row through the service-role client (the columns exist: `not null default 'none'` and `'{}'`), or from the story's own columns when no universe is pinned, or `none`. Keep it in one function so B2b can replace it with the proper `universes.ts` read.

**Facts from part 1 you must build on** (details: Rounds 1 to 3 of `handoffs/2026-11-22-done-dice-phase-b1-schema.md`; types are already in `database.types.ts`):
- Three functions, callable by the service role only: `record_dice_roll` (25 arguments, exact list in the done note), `record_dice_override(story, actor, roll, expected head, replacement outcome, reason)`, `set_story_resolution(story, actor, model, config)` (model and config both null clears the settings).
- Every non-owner role, including the service role, has SELECT only on `dice_rolls`, `dice_roll_overrides`, `dice_roll_events`. All writes go through the functions. Do not try to insert, update or delete directly.
- Refusals come back as SQLSTATE `DR403` (forbidden), `DR404` (not found), `DR409` (conflict or wrong state, including a reused request key and a second binding check on one submission), `DR422` (invalid), `DR429` (more than 20 manual or free rolls by one actor on one turn). Map each to a typed error with a safe message.
- The database checks role, turn state, face and sum consistency, bounds (count 1 to 100, sides 2 to 1000, constant within 1000, modifier total within 100, at most 8 modifier entries) and that a roll without a check key carries nothing but dice. It does **not** know the dice models: refusing a configured check whose key the resolved model does not define, computing the modifier from the entity field, the tier target and the grade are yours, through the Phase A registry.
- A replay is the same actor, same turn, same request key and same input hash; anything else with that key is a conflict. The input hash is computed by you (SHA-256, hex) over a canonical encoding of the request, never over the faces.
- Signed-in clients cannot read these tables directly in this database (a pre-existing condition); all reads go through your projection with the service-role client.

**Sandbox notes for a Codex builder:** tests from `apps/web` with `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`); `npm run typecheck`; `npx openspec validate dice-roll-system` from the repository root. No Docker, no database commands, no registry access, no git branch or commit steps, no `npm run build`. Other jobs are active in creator mode files (`apps/web/src/lib/creator`, `app/viewers`, `app/overlay`, `app/api/creator`, `app/settings/creator`, `app/stories/[storyId]/creator-*`, Sentry setup, `rate-limit.ts`) and in `universes.ts` and the campaign importer: a typecheck or test failure located only in those files is theirs, report it and do not fix it.

Done note for this part: `handoffs/2026-11-22-done-dice-phase-b2a-services.md`. Tick 2.7 and 2.8 only if fully done.

## Manager note (7:27 PM): PART B2b, for the builder dispatched with this note
Part B2a (dice service and story settings, decisions 1 to 5 and 7) belongs to another builder and has not been written yet. **Your job is B2b only: decision 6, the rest of task 2.4 and task 2.6.**
- Migration `supabase/migrations/20261123000022_dice_universe_config.sql` (no `begin`/`commit` of its own) and `supabase/tests/dice_universe_config.sql` (new, ends with a visible success notice): the universe create, publish-version and fork functions accept and copy `resolution_model` and `resolution_config`. Find every definition and later redefinition of those functions (the private-canon and first-pin migrations `20261122000003` to `…006` changed some of them) and start from the latest one. Preserve every existing check, parameter default, permission, grant and private-data behaviour exactly; where the parameter list changes, drop the old signature so no old overload stays callable, and repeat the grants. Every existing caller must keep working: if a function is called positionally anywhere in SQL or by name from TypeScript, the new parameters go last with defaults.
- SQL shape checks only (as migration 020 does for the columns): the list of valid models stays in the TypeScript registry (constraint 1).
- `apps/web/src/lib/engine/universes.ts` and `universes.test.ts`: validate model and config with the Phase A registry before the call; pass them through on create, new version and fork; return them on reads; a version without settings reads as `none` with an empty config. `universes.ts` was changed today by two other finished jobs (combined canon compression and a required usage recorder): build on the file as it is, do not revert anything.
- `apps/web/src/lib/supabase/database.types.ts` by hand, your changed function signatures only.
- Do not touch: `dice.ts`, `stories.ts`, `settings-actions.ts` (B2a); applied migrations; `20261123000021_dice_binding_without_submission.sql` (another small fix, not yet applied, unrelated to your functions: do not load it); creator mode files; `.env.local`, `.env.development.local`.
- Database: migrations up to `20261123000020` are applied locally. Verify in one transaction that rolls back: `(echo "begin;"; cat supabase/migrations/20261123000022_dice_universe_config.sql; cat supabase/tests/dice_universe_config.sql; cat supabase/tests/gm_only_rule_visibility.sql; cat supabase/tests/rls_coverage.sql; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`. Never `supabase db reset` (it would destroy the owner's local story), `supabase migration up`, `supabase db push`, or anything that commits. Afterwards the functions in the database must still be the old ones.
- Acceptance: the SQL test covers grants and `search_path` of each changed function, no old overload callable, config copied on new version and fork, defaults for callers that pass nothing, shape refusals, and unchanged private-canon and first-pin behaviour (`gm_only_rule_visibility.sql` passes after your migration); universe tests for validation before the call, pass-through, reads and the `none` default; full suite and typecheck (a failure located only in creator mode files or B2a files is another job's: report it, do not fix it); `npx openspec validate dice-roll-system` from the repository root.
- Done note: `handoffs/2026-11-22-done-dice-phase-b2b-universe-config.md`. Tick 2.4 and 2.6 only if fully done. Keep usage low: read what you need, not the whole repository.
