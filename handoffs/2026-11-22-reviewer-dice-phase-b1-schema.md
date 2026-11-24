# Handoff: review dice roll system, Phase B part 1 (schema, record and override functions)

**From:** Manager  **To:** Reviewer (a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` tasks 2.1, 2.2, 2.3, override half of 2.4, 2.5, review 1

## Goal
Decide whether the dice tables, the settings guard and the three service-only functions are correct: a roll cannot be recorded by someone not entitled, cannot be recorded twice or altered, a hidden roll cannot be read by a player, and nothing here can block or break deleting a story, account, chapter or turn. This is a correctness review of our own migration and tests.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-b1-schema.md` (the brief, eleven binding Manager decisions) and `handoffs/2026-11-22-done-dice-phase-b1-schema.md` (including the builder's own choices and its mutation results)
- `openspec/changes/dice-roll-system/design.md` D1, D2, D3, D6 and the Manager amendments at its end (they override the older text); `specs/dice-resolution/spec.md`
- `supabase/migrations/20261123000020_dice_resolution.sql`, `supabase/tests/dice_resolution.sql`, the builder's edit in `supabase/tests/rls_coverage.sql`, the dice entries in `apps/web/src/lib/supabase/database.types.ts`
- Phase A bounds: `apps/web/src/lib/engine/dice-notation.ts`, `resolution-models.ts`
- Context: the `stories`, `turns`, `submissions`, `entities`, `story_members` definitions and their later changes; `20261123000013_gatekeeper_rulings.sql` and `20261123000015_creator_poll_source_deferred.sql` as the patterns the builder was told to copy
- `CLAUDE.md` constraints 1, 3, 4, 5

## Manager evidence (5:12 PM by the system clock)
**The migration is NOT applied.** It is held until an earlier-numbered migration from another job (`20261123000019`) lands. In one rolled-back transaction: the migration, then `dice_resolution.sql` (`all checks passed`), then fourteen existing SQL tests (`rls_coverage`, `delete_chapter`, `delete_orphan_turn`, `archive_restore_chapter`, `rollback_conflict`, `creator_viewer_polls`, `creator_settings`, `gatekeeper_rulings`, `moderation_completion`, `gm_only_rule_visibility`, `search_story_visibility`, `edit_chapter_prose`, `gm_canon_edit`, `take_as_fact_audit`): exit 0. Nothing persisted. `supabase/tests/creator_poll_services.sql` is being rewritten by another job right now and fails against the current database for that reason: leave it out. The builder reported one app test failing, `src/cf-safety.test.ts`, caused by the other job's unfinished environment key change, not by dice files.

## Questions to answer
1. **Settings guard.** The trigger on `stories` lets a change of the two settings columns through only when `current_user` is `postgres`, `service_role` or `supabase_admin`. Is that sound? Which existing paths insert or update `stories` and under which role (story creation functions, universe pinning, imports, account deletion, the app's own settings writes): can any of them now fail, or bypass the guard? Is a role list the right mechanism, or is there a simpler and safer one? Does `set_story_resolution` enforce owner or GM, standalone story and no live turn, and can two calls or a call racing a turn lock slip through?
2. **Recording.** For `record_dice_roll`: every refusal in decision 7 (role, turn state, player limits, entity control, face, sum and bound validation, the 20-per-actor limit, one binding check per submission, cross-story ids). Is the turn row locked before the checks that depend on it? Can a player record a graded, binding or hidden roll by any combination of arguments? Can the limit or the idempotency key be raced (two calls at once)? Is the idempotent replay answered before or after authorization, and can a replay leak a row to someone who should not see it? Twenty-five positional arguments: is anything trusted from the caller that the function could derive or verify itself (turn number, hidden audience, requested_via, modifier total, input hash)?
3. **Override.** Owner or GM only, turn open or failed, graded roll only, reason bounds, stale head conflict, linear chain under concurrency, event written in the same transaction, faces and totals untouched.
4. **Reading.** With the membership helpers granted (inside your rolled-back transaction) and with them as they are today: what can each of non-member, spectator, player, other player, GM, owner and anon read from each table? Can a hidden `gm_only` roll or its override be read by a non-GM through any column, join or the events table? Does any event column leak notation, faces, totals, tier, grade, objective, entity or submission?
5. **Lifecycle.** Delete a story, an account (member, roll requester, override author), a chapter, a turn, a submission and an entity with rolls, overrides and events attached, with constraints set immediate: does each succeed and leave what the amendments say (no dice rows after a story delete; roll kept with the key nulled and `turn_number` intact otherwise)? The builder could not find a case that needs the deferred keys: are they needed, harmless, or risky?
6. **Append-only.** No client write grant or policy; `rls_coverage.sql` covers the three tables. Is "grant all to service_role" appropriate given corrections must be new rows?
7. **Constraint 1.** Any list of model slugs, genres or media types in SQL? Does `resolution_model` shape-check only?
8. **The builder's choices** (in its done note: `requested_via` derivation, explicit modifier total, hash passed in, replay before the open check, dropped `binding_shape` check, the chain index, disabling `turns_moderation_protection` inside the test): any wrong or unsafe? Does disabling that trigger in the test hide a real conflict between dice recording and moderation protection?
9. **Tests.** Real roles and real refusals, or assertions that pass for the wrong reason? Repeat or extend the builder's mutation checks for the rules you consider most important; name any rule whose removal the test does not notice.
10. Hand-edited types match the migration? Tasks 2.1 to 2.3 accurately ticked, design note accurate?

## Scope
- **Do:** read; run the migration and tests only inside one transaction that rolls back: `(echo "begin;"; cat supabase/migrations/20261123000020_dice_resolution.sql; cat <test or probe files>; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`. Mutated copies of the migration go in the session scratch directory, never in the project. `npm run typecheck` from `apps/web` if useful. Write only under `handoffs/` and the scratch directory.
- **Do not:** edit any source, spec, migration, test or config file; run `supabase db reset` (it would destroy the owner's local story), `supabase migration up`, `supabase db push`, anything that commits to the database, `npm run build`, model or network calls, git commit; read or print `.env.local` or `.env.development.local`. Afterwards no dice table or function may exist in the database.

## Return format
Write `handoffs/2026-11-22-done-dice-phase-b1-schema-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real output, what was verified by running versus by reading, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
