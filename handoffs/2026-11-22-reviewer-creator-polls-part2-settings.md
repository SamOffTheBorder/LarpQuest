# Handoff: review creator mode, part 2 (capability, plugin settings, rate limits)

**From:** Manager  **To:** Reviewer (a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 2.1, 2.2, 3.2, review 1

## Goal
Decide whether the creator switch, the plugin registry and settings, the effective-access check, the two settings functions and the rate-limit policies are correct and cannot be used to gain a right the user does not have. This is a correctness review of our own application code, migration and tests.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-part2-settings.md` (the brief, eight binding Manager decisions) and `handoffs/2026-11-22-done-creator-polls-part2-settings.md`
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 1 and 7 and the Manager amendments at its end; `specs/creator-plugins/spec.md`
- `supabase/migrations/20261123000016_creator_settings_functions.sql`, `supabase/tests/creator_settings.sql`; for context `20261123000014_creator_viewer_polls.sql` (the columns) and the `story_members` table, policies and grants in `20260812000001_stories_and_members.sql` and later migrations
- `apps/web/src/lib/creator/registry.ts`, `settings.ts`, `settings.test.ts`; `apps/web/src/lib/engine/profiles.ts` and its test; `apps/web/src/lib/rate-limit.ts` and its test; the two new declarations in `apps/web/src/lib/supabase/database.types.ts`
- `CLAUDE.md` constraints 1 and 5

## Manager evidence (local database, 4:22 PM)
`supabase migration up` applied `20261123000016` only. `creator_settings.sql`: `creator_settings: all checks passed`. `creator_viewer_polls.sql` (three notices) and `rls_coverage.sql` still pass. Local advisors: no issues. App suite 1555 of 1555 (126 files), typecheck clean. The builder's two-session race check is a manual recipe, not automated.

## Questions to answer
1. **Capability.** Can any path change another user's `creator_enabled`? What happens for a user with no profile row? Is existing profile behavior unchanged?
2. **Who writes what.** Can a member's save alter `approved`, `role`, `user_id` or `story_id`, in TypeScript or by calling the function with crafted input? Can an owner or GM approval alter `plugins`? Can a player, spectator or non-member approve? Can a GM approve in a story they do not belong to? Is the actor id always the verified signed-in user, never a value the client supplies?
3. **The functions.** Grants, `search_path`, row locks, behavior on a missing member, on non-object input, and when `creator_settings` is `{}`. Do two saves at the same moment (one preference, one approval) both survive? Reason about the locks; say what is and is not proven by the test.
4. **Parsing and failure.** Unknown slug, unknown key, wrong type, out-of-range duration: rejected with no write? A malformed stored value: every feature off, reported and not thrown? Does anything read `creator_settings` without going through the strict parser?
5. **Effective access.** Is `getCreatorAccess` the only place that decides access, and is each condition (account flag, role, enabled, approved, dependencies) checked against current data? Can a spectator or non-member ever get access? Are dependencies transitive (`stream_overlay` needs `viewer_polls` needs `viewer_links`)?
6. **Direct writes.** The builder reports that signed-in users still hold table-level UPDATE on `story_members` and that a direct update is refused today only because the update policy's helper is not executable by them. State exactly what protects `creator_settings`, `role` and the approval part from a direct signed-in update today, what would happen if that helper were made executable again (an open owner decision), and whether a column-level protection should be added now. Mark it fix-now or owner-decision.
7. **Registry discipline (constraint 1).** Any branch on a plugin slug outside `registry.ts`, or on genre, universe or media type anywhere? Is the structural test that checks this meaningful or trivially passing?
8. **Rate limits.** Does every policy carry `failClosed`, all false? Is behavior on a counter error unchanged (log and allow)? Do existing tests pass unchanged? Are the six new policies the ones in decision 7 with the right numbers?
9. **Tests.** Which tests fail if the approval role check were removed, if the member save wrote the whole settings object, if the dependency check were removed, if the strict parser accepted unknown keys? Name any that would not.
10. Hand-edited types match the migration? Task checkboxes accurate?

## Scope
- **Do:** read; run `npx vitest run src/lib/creator src/lib/engine/profiles.test.ts src/lib/rate-limit.test.ts`, the full suite (`npm test`) and `npm run typecheck` from `apps/web`. You may run the existing SQL test files and your own probes against the local database, only inside a transaction that you roll back (`docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q < file`, files beginning with `begin;` and ending with `rollback;`). Write only under `handoffs/`.
- **Do not:** edit any source, spec, migration, test or config file; run `supabase db reset`, `supabase migration up`, `supabase db push`, anything that commits to the database, `npm run build`, model or network calls, git commit.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part2-settings-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, what was verified by running versus by reading, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
