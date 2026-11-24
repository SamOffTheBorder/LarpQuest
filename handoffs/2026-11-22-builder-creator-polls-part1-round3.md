# Handoff: creator polls part 1, fix round 3 (review findings 1 to 3)

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 1.1, 1.2, 1.5, fix round 2

## Goal
Close the findings of the independent review of part 1 with one new migration and test additions. The original builder (Codex) is out of usage, so this is a fresh session: everything is in the files.

## Read first
- `handoffs/2026-11-22-done-creator-polls-part1-schema-review.md` (findings 1 to 5 and the reviewer's probe `handoffs/logs/2026-11-22-creator-polls-review-probe.sql`)
- `supabase/migrations/20261123000014_creator_viewer_polls.sql` and `20261123000015_creator_poll_source_deferred.sql` (both applied locally: do not edit them), `supabase/tests/creator_viewer_polls.sql`
- `handoffs/2026-11-22-builder-creator-polls-part1-schema.md` (the original brief and its amendments) and `handoffs/2026-11-22-done-creator-polls-part1-schema.md`
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 2 and 5 and the Manager amendments at its end

## Manager decisions (binding)
1. **Finding 1, detaching the source.** In `guard_poll_submission`, `source_creator_poll_id` may go from a value to null only when the poll row it pointed to no longer exists (the delete cascade case). While the poll exists, nulling the source is refused for every role, like any other change to a poll-origin action. Detaching `user_id` and `entity_id` stays allowed as now. Check that every real delete in the existing matrix still passes; the set-null action runs after the poll row is gone. `guard_frozen_submission` is not changed.
2. **Finding 2, votes.** Two layers: (a) a trigger on `creator_poll_votes` refuses an insert unless the poll is `open`, database time is before `closes_at`, and `option_id` is one of the poll's option ids; votes cannot be updated (first vote wins is enforced by the unique key and by refusing updates); (b) the lazy-close tally inside `confirm_creator_poll` counts only votes created before `closes_at` and only for known option ids, so it is right even for rows written by another path. Replace the function with the same signature and grants.
3. **Finding 3, token hashes.** Signed-in users do not need the hashes. Keep the row policy, and make the two hash columns unreadable by `authenticated` with column-level grants (revoke table select, grant select on the other columns). The service role is unaffected. Assert that the creator, owner and GM can still read the non-hash columns and get a permission error on the hash columns.
4. Findings 4 and 5 need no change. Do not add anything else.

## Scope
- **Do:** one new migration `supabase/migrations/20261123000017_creator_poll_review_fixes.sql`, written WITHOUT its own begin and commit (the Supabase CLI wraps it); additions to `supabase/tests/creator_viewer_polls.sql`; `apps/web/src/lib/supabase/database.types.ts` only if a signature changes (none should); a "Round 3" section in `handoffs/2026-11-22-done-creator-polls-part1-schema.md`.
- **Do not touch:** applied migrations (everything up to `20261123000016`), `supabase/tests/rls_coverage.sql`, `supabase/tests/creator_settings.sql`, application code, anything under `apps/web/src/lib/creator`, the reviewer's files under `handoffs/logs/`.
- **Database:** you may verify without persisting anything: `(echo "begin;"; cat supabase/migrations/20261123000017_creator_poll_review_fixes.sql; cat supabase/tests/creator_viewer_polls.sql; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q` from the project root (the test file opens its own transaction; a "transaction already in progress" warning is expected). Afterwards confirm nothing persisted (for example, the new trigger must not exist in `pg_trigger`). Never run `supabase db reset`, `supabase migration up`, `supabase db push`, or anything that commits. Another reviewer is running rolled-back probes at the same time; that is fine.
- No model calls, no network, no commits, no `npm run build`.

## Acceptance checks
- [ ] Test additions, each failing without the migration: a privileged (service role or table owner) attempt to null the source while the poll exists is refused; after the poll is deleted the row's source is null and its text unchanged; a vote on a draft, closed or cancelled poll, after `closes_at`, or with an unknown option id is refused; a vote cannot be updated; late or unknown-option vote rows inserted with the trigger disabled (to simulate another writer) do not change the tally or the winner; the creator, owner and GM read non-hash link columns and are refused on the hash columns; players, spectators, outsiders and anon still read nothing.
- [ ] The existing three blocks of `creator_viewer_polls.sql`, including the real delete matrix with `set constraints all immediate`, still pass.
- [ ] Your rolled-back probe output (last lines) and the proof that nothing persisted.
- [ ] `npm test` and `npm run typecheck` from `apps/web` still pass (paste totals).

## Return format
Add a "Round 3" section to `handoffs/2026-11-22-done-creator-polls-part1-schema.md`: each finding's root cause and fix, test names, real output, the SQL commands for the Manager. Report a failing check as failing.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
