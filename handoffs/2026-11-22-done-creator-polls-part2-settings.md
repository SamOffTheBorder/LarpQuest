# Done: creator mode part 2, capability, plugin settings, rate limits

**From:** Builder  **Date:** 2026-11-22  **Tasks:** `creator-mode-and-viewer-polls` 2.1, 2.2, 3.2 (ticked)
Inherited an earlier session's partial edits to `rate-limit.ts` and its test (reviewed, kept, extended).

## What changed and why
- **Capability (2.1):** `profiles.ts` has `getCreatorEnabled(userId)` (false with no row), `setCreatorEnabled(userId, enabled)` (updates only that id; no row throws `ProfileRequiredError`: "Choose a username first, then creator features can be switched on."; nothing is invented).
- **Registry (2.2):** `lib/creator/registry.ts` holds the three plugins (slug, Zod shape, defaults, dependencies). It is the only file with slug literals.
- **Settings (2.2):** `lib/creator/settings.ts`: strict parse of `{plugins, approved}` with defaults, malformed value gives all-off plus `ok:false` (never thrown); `validatePluginsInput`, `validateApprovedInput`; `getCreatorSettings`; `saveOwnPluginSettings`; `saveCreatorApprovals`; `getCreatorAccess`.
- **SQL:** migration `20261123000016_creator_settings_functions.sql` adds `set_creator_member_plugins(story, actor, plugins)` and `set_creator_member_approved(story, actor, member, approved)`. Security definer, `search_path=public, pg_temp`, row locks (`for no key update` on the target, `for key share` on the actor, so two GMs approving each other cannot deadlock), `jsonb_set` on one key, execute revoked from public/anon/authenticated, granted to service_role. They return `{outcome: ok|not_member|refused_role}`; non-object input raises 22023. No begin/commit.
- **Rate limits (3.2):** `failClosed` on every policy (all false), `POLICIES` now exported, six new policies as decided; with `failClosed` a counter error raises the existing `RateLimitExceededError`.
- `database.types.ts`: only the two function declarations added.

## Files
`apps/web/src/lib/engine/profiles.ts` + test; `apps/web/src/lib/creator/registry.ts`, `settings.ts`, `settings.test.ts`; `apps/web/src/lib/rate-limit.ts` + test; `apps/web/src/lib/supabase/database.types.ts`; `supabase/migrations/20261123000016_creator_settings_functions.sql`; `supabase/tests/creator_settings.sql`; `openspec/changes/creator-mode-and-viewer-polls/tasks.md` (2.1, 2.2, 3.2 ticked).

## Tests by name
- profiles (5 new in `creator capability`): off with no row; on/off round trip; missing row refused and not invented; only the named account changes; username untouched.
- settings.test.ts (40): defaults for `{}`; 7 malformed-stored cases; stored values beat defaults; 5 rejected inputs with zero rpc calls; duration bounds accepted; member save cannot change approved; non-member refused; owner/GM approve any member incl. self without touching plugins; player and spectator refused; non-member actor/target; 3 rejected approvals; one access test per reason code (account_flag_off, not_a_member, spectator, malformed_settings, unknown_plugin, not_enabled, not_approved, dependency_missing) plus allowed for player/owner/gm; stream_overlay refused when viewer_polls not approved; structural no-slug-literal test over `src/lib/creator`.
- rate-limit.test.ts (13): all policies have failClosed false; six new policies' budgets and fail-open; a failClosed policy raises on counter error.
- The settings tests use a fake rpc that emulates the SQL semantics; the real SQL is covered by the SQL test.

## Checks (real output)
- Focused: 3 files, 71 passed (before a type-only fix to the test).
- `npm test -- --configLoader native --pool threads`: Test Files 126 passed, Tests 1555 passed (baseline 1508).
- `npm run typecheck`: exit 0, no errors.
- `npx openspec validate creator-mode-and-viewer-polls`: "Change 'creator-mode-and-viewer-polls' is valid".
- Rolled-back SQL probe (migration + test inside begin/rollback, via docker exec): `NOTICE: creator_settings: all checks passed`. Afterwards `select proname from pg_proc where proname like 'set_creator%'` returned no rows (nothing persisted). Note the probe prints two harmless transaction warnings because the test file has its own begin/rollback.

## SQL commands for the Manager
Apply: `docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q < supabase/migrations/20261123000016_creator_settings_functions.sql` (or `supabase migration up`). Test: `docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q < supabase/tests/creator_settings.sql`. The two-session race is not automated; a manual recipe is in the test file's closing comment.

## Not done as decided / judgement calls
- Nothing contradicted a decision.
- Any member, including a spectator, may save their own `plugins` preferences; access is still refused to spectators in `getCreatorAccess`. Say if you want spectators blocked at write time.
- `saveOwnPluginSettings` replaces the whole `plugins` part; the caller sends the complete map.
- The "direct signed-in update refused" check passes today (probe) via the `story_members_update` policy (`is_story_owner`), with the authenticated role still holding table UPDATE on all columns. An owner could in theory update `creator_settings` through the policy if `is_story_owner` ever became executable. I did not revoke table UPDATE (not in scope, and `transfer_story_ownership` and tests touch the table); recommend a column-level revoke as an owner/Manager decision.
- Dependency evaluation: each failing dependency yields one `dependency_missing(slug)` for the direct dependency, even if the failure is deeper in the chain.

## What part 3 should call
`getCreatorAccess(storyId, userId, slug)` for every creator action; `getCreatorSettings` to read parsed settings (e.g. `plugins.viewer_polls.requireSignIn`, `defaultDurationSeconds`); `saveOwnPluginSettings`, `saveCreatorApprovals`; `getCreatorEnabled`/`setCreatorEnabled`; rate-limit actions `viewer_join`, `viewer_vote`, `viewer_vote_ip`, `creator_poll_start`, `creator_link_create`, `creator_public_read`.

## Open question
Revoke table-level UPDATE on `story_members` from authenticated (column-level re-grant only where needed)?

## Round 2 (review follow-up)
Review: `handoffs/2026-11-22-done-creator-polls-part2-settings-review.md` (APPROVE; findings 3, 5, 6 addressed at test level).

Changed:
1. `supabase/tests/creator_settings.sql`: second story B (owner, GM, member) plus a member of both stories. Asserts an actor from A gets `not_member` and changes nothing in B for both functions, including a GM of A approving a B member (via B and via A) and a GM of B approving an A member; a member of both stories is approved only in the named story, and plugins saved in B do not appear in A; JSON null and SQL NULL are refused (22023) by both functions.
2. `apps/web/src/lib/rate-limit.test.ts`: two tests. The limiter receives the exact key given (including a trailing space and an IPv6 string); with a fixed-window fake counter keyed by action and key, exhausting an identity key on `viewer_vote` does not refuse `viewer_vote_ip`, another identity, or another IP, and vice versa. Task 3.2 wording in `tasks.md` corrected: key construction (trusted-IP derivation, identity keys) belongs to the routes in a later part.
3. `POLICIES` NOT frozen: my own test `raises the existing error on a counter error when a policy is failClosed` toggles `POLICIES.viewer_vote.failClosed` to exercise the only branch no shipped policy reaches. Freezing would remove that test. Left as is (it is exported only for that test).
4. `settings.test.ts`: structural test now walks `src/lib/creator` recursively, takes slugs from `creatorPluginSlugs()`, skips only `registry.ts` and test files, and a second test proves the detector matches a slug literal in an `if` and a `case`.

Manager decisions recorded, no code change: actor lock stays `FOR KEY SHARE` (finding 2); table-level UPDATE on `story_members` (finding 1) goes to the owner with the related open decision.

Real output:
- SQL test (test file only, migration already applied): last line `NOTICE:  creator_settings: all checks passed`; afterwards `select count(*) from stories where title in ('Settings','Other')` = 0.
- Touched files: `rate-limit.test.ts` + `src/lib/creator`: 2 files, 56 tests passed.
- `npm test`: 126 files, 1558 tests passed.
- `npm run typecheck`: exit 0 (one intermediate type error in my new test state was fixed).
- `npx openspec validate creator-mode-and-viewer-polls`: valid.
