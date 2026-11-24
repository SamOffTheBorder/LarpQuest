# Handoff: remove direct write rights on the membership table

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** hardening follow-up from the creator mode part 1 review (no OpenSpec task; recorded in `handoffs/STATUS.md`)

## Goal
Signed-in and anonymous database roles must not be able to insert, update or delete rows of `public.story_members` directly, now or after any later change to the membership helper functions. Roles, creator plugin settings and creator approvals live on that table; today a direct write is stopped only by a side effect. First prove no app flow depends on direct writes; then write the migration and its test. The Manager applies it after an independent review.

## Facts the Manager read from the local database (you have no database access)
- Table grants on `public.story_members`: `anon` and `authenticated` each hold DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE (Supabase defaults); so do `postgres` and `service_role`.
- Policies, all for every role: `story_members_select` using `is_story_member(story_id)`; `story_members_insert` with check `is_story_owner(story_id) OR EXISTS (select 1 from stories where stories.id = story_members.story_id and stories.owner_id = (select auth.uid()))`; `story_members_update` using and with check `is_story_owner(story_id)`; `story_members_delete` using `(is_story_owner(story_id) OR is_story_role(story_id, ARRAY['gm'])) AND role <> 'owner'`.
- `is_story_member(uuid)`, `is_story_owner(uuid)` and `is_story_role(uuid, text[])` are security definer and NOT executable by `authenticated` (an August hardening). So every policy above currently raises a permission error for a signed-in user: direct reads and writes both fail, and the app reads and writes through the server. If execute were ever granted back, a story owner could change any member's role, creator settings and approvals from the browser, skipping all validation in the app and in the creator functions.
- Latest applied migration: `20261123000022_dice_universe_config.sql`. Your migration is `supabase/migrations/20261123000023_story_members_write_grants.sql`.

## Step 1: survey (before writing any SQL)
List every place that writes `story_members`:
- In `apps/web/src`: every `.from('story_members')` followed by insert, update, upsert or delete, and every RPC whose function writes the table. For each, say which client performs it (the service-role client, or a client carrying the user's session) with file and line, by reading how that module obtains its client.
- In `supabase/migrations`: every function that writes the table, whether it is security definer or invoker, who owns it, and who may execute it (latest definition wins; several functions were redefined).
- Scripts under `apps/web/scripts` and the campaign importer.
Put the result in the done note as a table. **If any path writes the table through a user-session client or a security invoker function callable by `authenticated`, stop after the survey**: write no migration, describe the path, and return it as a question.

## Step 2: migration (only if the survey is clean)
1. Revoke INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER on `public.story_members` from `anon` and `authenticated`. Keep SELECT (it stays policy-gated). Do not touch `service_role` or `postgres`.
2. Do not drop or alter any policy and do not change any function (the write policies become unreachable; note that in a comment, they are removed only with the owner's approval).
3. Idempotent and safe to re-run; a header comment says why (two sentences) and names this handoff.
4. Nothing else in the migration.

## Step 3: test
New `supabase/tests/story_members_write_grants.sql`, in the style of the existing files there (read two of them first, for example `creator_settings.sql` and `rls_coverage.sql`: one transaction, rolled back, raises on failure, real role switches with JWT claims):
- `has_table_privilege` is false for `anon` and `authenticated` for each revoked privilege, true for SELECT, and true for `service_role` INSERT, UPDATE, DELETE.
- As `authenticated` with the owner's JWT of a fixture story: a direct insert of a new member, a direct update of a member's role, a direct update of the creator columns, and a direct delete each fail with SQLSTATE 42501, and the rows are unchanged afterwards.
- The same four as `anon`.
- The legitimate paths still work in the same transaction: creating a story through its function makes the owner row; joining through the invite function makes a member row; the two creator settings functions still update their columns (call them as the role the app uses, which the existing creator tests show).
- A simulation of the feared future: inside the transaction grant execute on `is_story_owner(uuid)` to `authenticated`, repeat the owner's direct update, and assert it still fails with 42501 (this is the assertion that fails without the migration; say so in a comment).
You cannot run it. Write it carefully against the applied schema by reading the migrations; the Manager runs it and returns any failure to you.

## Scope
- **Do:** the migration, the SQL test, the done note. If `supabase/tests/rls_coverage.sql` keeps an inventory that must know about grants, say so in the done note and do not edit it.
- **Do not touch:** any existing migration, any app source, `database.types.ts`, specs, docs, `package.json`, `.env.local`, `.env.development.local`. No database commands, no network, no build, no git branch or commit steps. Nothing is to be applied or pushed anywhere.
- From `apps/web` run `npm test -- --configLoader native --pool threads` and `npm run typecheck` once at the end to confirm you changed nothing they see (other jobs are active: a failure located in `sentry-scrub`, `roles`, dice or creator files is theirs; report and continue).

## Acceptance checks
- [ ] Survey table complete, with file and line for every writer and the client it uses.
- [ ] Migration contains only the revokes; test covers every bullet of step 3.
- [ ] Suite and typecheck totals pasted.

## Return format
Write `handoffs/2026-11-22-done-membership-write-grants.md` from `~/.agents/templates/done-note.md`: the survey table, the files, what could not be verified without a database, questions.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Manager clarification after the survey (2026-11-22, 7:44 PM)
The stop condition was worded too broadly (Manager error). It means only: a direct table write through a client carrying the user's session, or a security invoker function that `authenticated` may execute. A security definer function called through the user's session is not a stop: it writes with its owner's rights, so revoking table rights from `anon` and `authenticated` does not affect it. Read from the local database by the Manager: `join_story_via_invite(text)`, `leave_story(uuid)` and `transfer_story_ownership(uuid,uuid)` are security definer, owned by `postgres`, executable by `authenticated`; `create_story(...)`, `set_creator_member_plugins(...)` and `set_creator_member_approved(...)` are security definer, owned by `postgres`, not executable by `authenticated`. Your survey found no direct user-session write and no invoker writer, so the survey is clean: continue with steps 2 and 3.

Additions to the step 3 test: after the revoke, called as `authenticated` with the right JWT, `leave_story` removes the caller's own member row and `transfer_story_ownership` moves ownership (both currently work this way in the app), in addition to the invite join. If a function's own checks make one of these hard to set up in a fixture, say which and why, and cover the others.

## Gate
None for writing it. Applying it to the hosted database is the owner's decision with the other migrations.
