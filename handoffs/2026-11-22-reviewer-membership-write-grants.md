# Handoff: review the membership table write-grant hardening

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** membership write grants, review 1

## Goal
Decide whether revoking direct write rights on `public.story_members` from `anon` and `authenticated` is safe to apply: nothing the app does today breaks, and the test would notice if it did.

## Read first
- `handoffs/2026-11-22-builder-membership-write-grants.md` (facts read from the database, the three steps, the Manager clarification after the survey) and `handoffs/2026-11-22-done-membership-write-grants.md` (the survey table)
- `supabase/migrations/20261123000023_story_members_write_grants.sql` (new, not applied) and `supabase/tests/story_members_write_grants.sql` (new)
- The migrations that define the table, its policies and every function that writes it (the done note's table names them; verify the list yourself by searching `supabase/migrations` for `story_members`)
- App code that touches the table: search `apps/web/src` and `apps/web/scripts` for `story_members` and for the RPC names

## Manager evidence
Run against the local database, nothing committed: the test alone (without the migration) fails with `anon retains INSERT`; the migration followed by the test in one rolled-back transaction ends with `story_members_write_grants: all checks passed`, exit 0; afterwards `authenticated` still holds INSERT in the real database and the table still has its 4 rows. The Manager stripped a UTF-8 byte-order mark from the start of both new files (no other SQL file in the repository has one); no other byte was changed. You have no database: judge the SQL by reading.

## Questions to answer
1. **Survey.** Do your own search. Is there any direct insert, update, upsert or delete on `story_members` through a client carrying the user's session, any security invoker function that writes the table and is executable by `authenticated` or `anon`, any trigger function running as invoker that writes it as a side effect of a user-session write to another table, or any view or foreign-key action that needs the invoking role's rights? Anything in Supabase Realtime, storage policies or auth hooks that depends on these grants?
2. **REFERENCES and TRIGGER.** Revoking them from the two roles: can it affect existing foreign keys to this table, existing triggers, or a later migration run by `postgres`? TRUNCATE likewise.
3. **Policies left in place.** The write policies become unreachable. Any behaviour change for `service_role` or for definer functions (they bypass or own)? Any policy on another table that reads `story_members` and could be affected (reads keep SELECT)?
4. **The test.** Does it switch roles for real and assert SQLSTATE 42501 and unchanged rows for each of the four direct writes, as both roles? Does the simulation (grant execute on `is_story_owner` to `authenticated` inside the transaction, repeat the owner's direct update) actually reach the grant check, and would it fail without the migration? Do the legitimate paths (create, invite join, leave, transfer, the two creator settings functions) run as the roles the app really uses, and assert the resulting rows? Which assertion would fail if a future migration re-granted INSERT to `authenticated`? Does the test leave anything behind (it must roll back)?
5. **Idempotence and scope.** Migration contains only the revoke; safe to run twice; nothing else changed anywhere in the repository by this job (the done note lists two new files only).
6. **Hosted database.** Anything about a hosted Supabase project (default privileges, the dashboard re-granting on table changes, `supabase db push` behaviour) that would make this revoke not hold or break there? Say what cannot be known from here.

## Scope
- **Do:** read; from `apps/web` run `npm test -- --configLoader native --pool threads` and `npm run typecheck` (other builders are editing `roles.ts`, the entity and world action files, `dice.ts`, `settings-actions.ts` and `database.types.ts` right now: a failure located only there is theirs; report and move on). Write only the review note under `handoffs/`.
- **Do not:** edit any source, migration, spec or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-membership-write-grants-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision, real check output, what was run versus read, and a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None. Applying to the hosted database is the owner's decision.
