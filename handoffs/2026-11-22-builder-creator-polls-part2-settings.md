# Handoff: creator mode, part 2: capability, plugin settings and rate limits

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 2.1, 2.2, 3.2

## Goal
Add the server-side pieces that decide whether a member may use creator features in a story: the per-account creator switch, the per-member plugin settings with owner or GM approval, the code registry of plugins, and rate-limit policies for the creator endpoints that later parts add. No pages, routes or UI in this part, and nothing about tokens, polls or votes.

## Read first
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 1 and 7; `specs/creator-plugins/spec.md`; the rate-limit requirement in `specs/creator-viewer-polls/spec.md`; tasks 2.1, 2.2, 3.2
- `supabase/migrations/20261123000014_creator_viewer_polls.sql` (applied locally, do not edit): `profiles.creator_enabled`, `story_members.creator_settings`, and how `confirm_creator_poll` checks capability and membership
- `apps/web/src/lib/engine/profiles.ts` and its test; `apps/web/src/lib/rate-limit.ts` and its test; how `story_members` is read and written by the engine today (`apps/web/src/lib/engine/stories.ts`, members code)
- `handoffs/2026-11-22-done-creator-polls-part1-schema.md` (what part 1 built and what it reports about `story_members` update policies)
- `CLAUDE.md` constraints 1 and 5, and the Zod 4 note about partial maps

## Manager decisions (binding)
1. **Capability (2.1).** `profiles.ts` gets a getter and a setter for the signed-in user's own `creator_enabled`. A user without a profile row is told to finish username setup first; no row or username is invented. Nobody can change another user's flag. Existing profile behavior is unchanged.
2. **Registry (2.2).** `apps/web/src/lib/creator/registry.ts` declares three plugins: `viewer_links` (no dependencies), `viewer_polls` (depends on `viewer_links`; settings `requireSignIn` default false, `defaultDurationSeconds` default 60, allowed 15 to 1800), `stream_overlay` (depends on `viewer_polls`). Each entry has slug, strict Zod settings schema, defaults and dependencies. Twitch is not registered in this part. Engine code never branches on a slug: anything slug-specific is data in the registry entry.
3. **Stored shape.** `story_members.creator_settings` holds `{ plugins: { <slug>: { enabled: boolean, ...settings } }, approved: { <slug>: boolean } }`, both parts optional, parsed with a strict schema on every read. A value that does not parse means every creator feature is off for that member (and is reported to the caller as malformed, not thrown).
4. **Who writes what.** The member writes only their own `plugins` part. The story's owner or a GM writes only the `approved` part, for any member of that story, including themselves. Neither write can change `role`, `user_id`, `story_id` or the other part. Unknown slugs and unknown keys are rejected and change nothing.
5. **Atomic writes.** The two parts are written by two service-only security-definer functions with a fixed `search_path` (new migration `supabase/migrations/20261123000016_creator_settings_functions.sql`): each locks the member row, checks the actor's current membership and role itself, and replaces only its own key with `jsonb_set`, so a preference save and an approval save at the same moment cannot overwrite each other. Execute revoked from `public`, `anon`, `authenticated`. The TypeScript validates with the registry schemas before calling them; the functions check structure (object, known top-level key) but not plugin semantics.
6. **Effective access.** One function answers "may this user use plugin X in this story now": the account flag is on, the user is currently owner, GM or player in the story (spectators and non-members never), the plugin is enabled by the member, approved by owner or GM, and every dependency also passes. It returns a reason code for each failing condition so later UI can explain it. This is the only place that decides access.
7. **Rate limits (3.2).** Extend `RateLimitedAction` and `POLICIES` in the existing module, with an explicit `failClosed` flag on every policy, false for all existing and new ones, so today's behavior on a counter error (log and allow) is unchanged. New policies from design section 7: `viewer_join` 20 per 5 minutes, `viewer_vote` 30 per minute, `viewer_vote_ip` 120 per minute, `creator_poll_start` 10 per hour, `creator_link_create` 20 per hour, `creator_public_read` 60 per minute. No second limiter, no new error type.
8. No model call. No genre, universe or media-type branch.

## Scope
- **Do:** `apps/web/src/lib/engine/profiles.ts` and test; `apps/web/src/lib/creator/registry.ts`, `settings.ts`, `settings.test.ts` (new); `apps/web/src/lib/rate-limit.ts` and test; the new migration; `supabase/tests/creator_settings.sql` (new); `apps/web/src/lib/supabase/database.types.ts` by hand (the two functions only); task checkboxes 2.1, 2.2 and 3.2 for the TypeScript parts when complete (say in the done note that the SQL is unrun).
- **Do not touch:** applied migrations; `supabase/tests/creator_viewer_polls.sql` and `rls_coverage.sql`; `turns.ts`, `gatekeeper.ts`, moderation code; any page, route or component; gateway, image, bake-off, dice, Cloudflare files; `package.json`, the lockfile, campaign folders, `.env*`. Another job is reviewing part 1 right now and a fix round may edit `turns.ts`, `database.types.ts` (creator tables) and the part 1 SQL: do not revert anything you did not write, and keep your `database.types.ts` edit to the two new functions.
- **Database:** no Docker in your sandbox. No `supabase` commands, never `supabase db reset`. The Manager applies the migration and runs the SQL test. You cannot run SQL: read it twice, and parenthesize any `case` used inside a PL/pgSQL `if` condition.
- No network, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`. Run file-editing scripts from the project root.

## Acceptance checks
- [ ] Profiles: own flag on and off; missing profile row refused with the setup message; another user's flag cannot be changed; existing profile tests pass unchanged.
- [ ] Settings: defaults when the column is `{}`; unknown slug, unknown key, wrong type, out-of-range duration each rejected with no write; a malformed stored value disables every feature and is reported; a member's save cannot change `approved`; an owner or GM approval cannot change `plugins`; a player or spectator cannot approve; a non-member cannot write anything.
- [ ] Effective access: one test per failing condition with its reason code (flag off, spectator, non-member, not enabled, not approved, dependency missing), and the passing case; `stream_overlay` is refused when `viewer_polls` is not approved.
- [ ] A structural test that no file outside `registry.ts` contains a plugin slug string literal in a condition (grep-style test over `src/lib/creator`).
- [ ] SQL test (the Manager runs it): grants and `search_path`; each function changes only its key and leaves `role`, `user_id`, `story_id` untouched; wrong actor refused; interleaved preference and approval writes both survive; a direct signed-in update of `creator_settings` or `role` is refused.
- [ ] Rate limits: every policy has `failClosed`; an exhausted budget raises the existing error with retry-after; a counter error still allows; existing rate-limit tests pass unchanged.
- [ ] Focused files, the full suite and `npm run typecheck` pass (paste totals); `npx openspec validate creator-mode-and-viewer-polls` exits 0.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part2-settings.md` from `~/.agents/templates/done-note.md`: what changed and why, files, tests by name, real check output, the SQL commands for the Manager, anything you could not do as decided, and what part 3 (links, polls, votes) should call from this part.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval.
