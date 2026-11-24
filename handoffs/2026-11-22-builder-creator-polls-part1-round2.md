# Handoff: creator polls part 1, fix round 2: the SQL test's delete matrix fails

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 1.1, 1.2, 1.5, fix round 1

## What the Manager did and saw (local database, 3:58 PM)
- Your blocker is resolved: the Manager added `creator_poll_votes` to the service-only exception list in `supabase/tests/rls_coverage.sql` (with a comment). `rls_coverage.sql` passes.
- `supabase migration up` applied `20261123000014_creator_viewer_polls.sql`. It is now applied locally: do not edit it; changes go in a new migration.
- `creator_viewer_polls.sql`: the first two blocks pass (`Creator schema, grants, RLS read matrix, scope, immutability and confirmation OK.` and `Failed acceptance/invalidation, live moderation claim refusal and lazy close tie OK.`). The delete matrix then fails:

```text
ERROR:  insert or update on table "submissions" violates foreign key constraint "submissions_source_creator_poll_id_fkey"
DETAIL:  Key (source_creator_poll_id)=(…) is not present in table "creator_polls".
CONTEXT:  SQL statement "delete from auth.users where id=creator"
PL/pgSQL function inline_code_block line 34 at SQL statement
```

## Manager diagnosis (verify it, do not take it on trust)
Deleting the creator fires two referential actions in one statement: `submissions.user_id` is set to null, and the creator's polls are deleted, which in turn sets `submissions.source_creator_poll_id` to null. The first update queues a foreign-key re-check on the row's unchanged `source_creator_poll_id`, which PostgreSQL does when the row version being updated was written by the current transaction (true for a fixture created in the same transaction, and it could be true in production for any transaction that both writes a poll-origin submission and removes its poll or creator). That queued check runs after the poll row is deleted and before the queued set-null runs, so it sees a dangling reference.

Probe, rolled back, nothing kept: with `alter table submissions alter constraint submissions_source_creator_poll_id_fkey deferrable initially deferred` issued first in the same transaction, the whole test file passes including `Real account/entity/story/orphan/archive-delete matrix in open/failed/locked/published OK.`

## Manager decision (binding unless your verification shows the diagnosis is wrong; then stop and say so)
1. New migration `supabase/migrations/20261123000015_creator_poll_source_deferred.sql`: make that one foreign key `deferrable initially deferred`, with a comment giving the reason above. The check then runs at commit, after the cascade has finished. Check whether any other new foreign key from `20261123000014` has the same shape (a row that is detached by one referential action while another action of the same statement updates it) and treat it the same way; list what you checked.
2. Because a deferred check never runs in a test that rolls back, the SQL test must force it: after every delete in the matrix, and at the end of each block, run `set constraints all immediate` (then back to deferred if needed) so a dangling reference would fail the test. Also assert directly that no submission has a `source_creator_poll_id` without a matching poll.
3. Confirm that the poll confirmation function is unaffected by the deferred check (an insert with a source that does not exist must still be refused before commit: the function already verifies the poll row under lock; add an assertion).
4. Update `database.types.ts` only if needed (it should not be).

## Scope
- **Do:** the new migration, `supabase/tests/creator_viewer_polls.sql`, your done note.
- **Do not touch:** applied migrations, `rls_coverage.sql`, application code, anything else.
- No database or `supabase` commands, no model calls, no network, no commits, no build. You cannot run SQL: read it twice.

## Return format
Add a "Round 2" section to `handoffs/2026-11-22-done-creator-polls-part1-schema.md`: whether the diagnosis holds and why, the change, what else you checked, the SQL commands for the Manager.

## If blocked
Stop and write the question in the done note.

## Gate
None.
