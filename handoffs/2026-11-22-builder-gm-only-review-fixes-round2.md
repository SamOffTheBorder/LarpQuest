# Handoff: GM-only rule visibility, review fixes round 2 (F1 remainder)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `gm-only-rule-visibility` fix round 2

## Goal
Close the two remaining parts of finding F1: the private row is read in the same database statement that checks the entitlement, and no transfer of story ownership can create an entitlement the universe owner did not create themselves. The first round's builder ran on an account that is out of usage, so this is a fresh session: everything is in the files below.

## Read first
- `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`, section "Re-review 1" (R1.1 and R1.2, and the other F1 cases it lists as fine)
- `handoffs/2026-11-22-builder-gm-only-review-fixes.md` (round 1 decisions) and `handoffs/2026-11-22-done-gm-only-review-fixes.md`
- `supabase/migrations/20261122000002_gm_only_rule_visibility.sql` and `20261122000003_private_universe_entitlement.sql` (both applied locally: do not edit them), `supabase/tests/gm_only_rule_visibility.sql`
- `supabase/migrations/20260817000003_create_story_with_universe.sql` (and any later `create or replace` of `create_story`: grep for it), `20260824000005_transfer_story_ownership.sql`, the `stories` table definition and its RLS policies and grants
- `apps/web/src/lib/engine/private-universe.ts` and its test, and every caller
- `openspec/changes/gm-only-rule-visibility/` (design, spec, tasks), `docs/docs/architecture/validation-gatekeeping.md`

## Manager decisions (binding; they replace round 1's "owner equality" rule)
1. **The entitlement is created only at story creation.** A story inherits a universe's GM-only rules and private canon when both hold: (a) the story was created by the universe's owner on that universe, recorded in a new column `stories.inherits_private_universe boolean not null default false`, set to true only inside `create_story` when `p_owner_id` is the owner of `p_universe_id`; and (b) the story's current owner is still the universe's owner. Transferring an outsider's story to the universe owner leaves the column false, so it grants nothing. Transferring the universe owner's story away fails (b), so inheritance stops, and it resumes if the story is transferred back.
2. **Clients can never set the column.** No authenticated or anon path may change it: check the `stories` update policy and column grants, and protect the column (a column-level revoke, or a trigger that rejects a change unless the session is the service role or the owner of the creation function; choose what fits the existing grants and say why). If `universe_id` can ever change on an existing story, the column is reset to false in the same statement.
3. **Backfill.** In the new migration, set the column true for existing stories whose owner is the universe owner. This is acceptable only because GM-only content has not shipped: say so in a comment. Do not touch any other row.
4. **Atomic read (R1.1).** Replace the multi-statement service read with one security-definer function, service role only, fixed `search_path`, for example `load_private_universe_for_story(p_story_id uuid)`, that returns the private row for the story's current pin only when decision 1 holds, in a single statement. `private-universe.ts` calls it and does no ownership check of its own in JavaScript. The schema-editing path, which loads by universe for the verified universe owner, gets the same treatment (one function, one statement). `can_read_private_universe` (the RLS helper) is replaced again so its story branch also requires the column.
5. **Do not change `transfer_story_ownership`.** Document the behavior in the design, the spec and the docs page: what happens to inheritance on transfer in each direction, and that `chapter_private_flags` stay readable by the current story owner and GMs (unchanged policy).

## Scope
- **Do:** one new migration `supabase/migrations/20261122000004_private_universe_inheritance.sql` (column, backfill, protection, replaced `create_story` with the same signature and grants, the read functions, replaced `can_read_private_universe`), extend `supabase/tests/gm_only_rule_visibility.sql`, update `apps/web/src/lib/engine/private-universe.ts` and its test and callers as needed, `apps/web/src/lib/supabase/database.types.ts` by hand, the OpenSpec change and the docs page.
- **Do not touch:** applied migrations, `transfer_story_ownership`, the validator, importer, image, tier, bake-off, dice and Cloudflare files, `package.json`, the lockfile, campaign folders, `.env*`. Other jobs have uncommitted work in the tree: do not revert anything you did not write. `apps/web/src/lib/ai/model-bakeoff.test.ts` is mid-edit by a job that was cut off and may fail: not yours.
- **Database:** no Docker in your sandbox. No `supabase` commands, never `supabase db reset`. Write the SQL so the Manager can apply it with `supabase migration up` and run the test through `docker exec -i supabase_db_storyforge psql`.
- No model calls, no network, no commits, no `npm run build`.

## Acceptance checks
- [ ] SQL test cases added (the Manager runs them): the Re-review 1 attack (universe owner is a member of the attacker's story; the attacker calls the real `transfer_story_ownership`; the attacker, now GM, selects the private row: zero rows; the read function returns nothing); the round 1 attacker-created pin (still zero rows); the universe owner's own story with a GM (allowed); that story transferred away with the real function (denied) and back (allowed); an authenticated owner trying to set the column directly (refused or no effect); `create_story` by a non-owner of a public universe (column false).
- [ ] Unit tests: `private-universe.ts` makes exactly one database call per load and performs no ownership comparison in JavaScript (assert on the mock); a denied story behaves exactly like a universe with no private row; a read error propagates.
- [ ] `npx vitest run` on the engine and import test files the round 1 done note lists, and `npm run typecheck`, pass (paste totals); report the full suite as observed.
- [ ] `npx openspec validate gm-only-rule-visibility` exits 0.
- [ ] RLS: any new table-level object follows constraint 5; functions are revoked from `public`, `anon` and `authenticated` unless the spec says a member calls them.

## Return format
Write `handoffs/2026-11-22-done-gm-only-review-fixes-round2.md` from `~/.agents/templates/done-note.md`: root causes, the protection you chose for the column and why, files changed, real check output, the exact SQL commands for the Manager, anything you could not do as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval.
