# Handoff: creator mode, part 3, round 2: fixes from review 1

**From:** Manager  **To:** Builder (the part 3 author)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 3.1, 3.3, 3.4, round 2

## Goal
Close findings F1 to F13 of `handoffs/2026-11-22-done-creator-polls-part3-services-review.md` (verdict CHANGES NEEDED). Read that note in full first: it has the line numbers, the probes and the mutation results. The decisions below settle every finding the reviewer left open.

## State
Migration `20261123000018_creator_poll_services.sql` is applied to the local database and must not be edited. Database fixes go in a new migration `supabase/migrations/20261123000019_creator_poll_service_fixes.sql` (no `begin`/`commit` of its own). Where a function's parameters change, drop the old signature in that migration so no old overload remains, recreate it, and repeat the revokes and the `service_role` grant. `20261123000020` belongs to another job.

## Manager decisions (binding)
1. **F1, cast result.** `castVote` parses what the database really returns for a vote (outcome plus the public poll shape) with its own strict schema; it never throws after a vote was saved because of a shape mismatch. Add a test that feeds each service the exact JSON the SQL function produces (take the shapes from a rolled-back run, do not invent them), and a SQL assertion on the key set each function returns, so the two sides cannot drift apart silently again.
2. **F2, story scope.** Open, close, cancel, creator read and the confirmation path take the story id and refuse (same answer as an unknown poll) when the poll is not in that story or not the actor's. TypeScript runs the access check on that same story id and reads settings from it. No function may act on a poll identified by poll id alone.
3. **F3, sign-in mode.** The vote function takes a flag saying whether the voter is a validated signed-in user and refuses with `sign_in_required` when the poll requires sign-in and the flag is false. `castVote` takes the voter identity (browser id, and the validated user id or null), learns the poll's mode from a service-side read, builds the digest from the user id in sign-in mode and from the browser id otherwise, and passes the flag. The public shape stays exactly four keys: a viewer learns that sign-in is needed from the refused vote.
4. **F4, access on public paths (decided: fix now, the spec requires it).** `castVote` and `readPollSnapshot` run the creator's access check for the polls plugin before any database call. When it fails, the vote is refused and the snapshot is "no poll". Losing plugin approval or switching the plugin off does not cancel the poll: it is hidden and frozen, closes at its deadline as usual, and reappears if access returns first. Cancellation on the next read stays for the three cases of the original decision (account flag, membership, entity control) and a published turn.
5. **F5.** Opening a poll first settles every expired open poll of that creator for the same turn and entity, then checks for a conflict.
6. **F6.** `turn_id` and `entity_id` are nullable in the creator-side schema; reading or cancelling a poll whose turn or entity was deleted works.
7. **F7, locking (decided: fix now).** A snapshot reads without a row lock first and takes the lock only when something must change (an open poll past its deadline, or a poll that must be cancelled), re-checking after it holds the lock. A snapshot of a poll that needs no change writes nothing and blocks nobody.
8. **F8.** A unique-key collision on the vote insert is caught and answered from the stored row: same option `repeat`, different option `conflict`.
9. **F9.** A revoked hash resolves exactly like an unknown or rotated one: `unknown`, no ids.
10. **F10, audience cookie.** The signed value binds story, creator, the current viewer-token hash, the browser identity and an expiry time that is inside the signed data and checked on verify (30 days, clock passed in for tests). The audience cookie name carries a short non-secret suffix derived from story and creator, so one browser can follow two creators. Keep everything the review found correct: no fallback secret, constant-time comparison over equal lengths, unambiguous MAC input, digest without the token.
11. **F11.** Revoke requires the actor to be the creator the link belongs to. It does not require the creator to still be active: someone who lost the flag must still be able to revoke.
12. **F12.** Add `CREATOR_SESSION_SECRET` as an optional variable in `apps/web/src/lib/env.ts` and `env.test.ts`, following how other optional feature secrets are declared there. An absent value must not break startup; `audience.ts` keeps its own length rule.
13. **F13, SQL test.** `creator_poll_services.sql` runs its calls as `service_role` where the role matters, replaces the loose confirmation assertion with exact expected outcomes, and adds cases for decisions 1, 2, 3, 5, 8 and 9 and for the vote trigger on its own (a direct insert past the deadline is refused even without the function). It ends with a visible success notice.
14. **Plugin names.** `registry.ts` exports named constants for the three plugin slugs. Replace the lookup by `defaultDurationSeconds` with them. The structural test keeps forbidding slug string literals outside `registry.ts`.

## Scope
- **Do:** the new migration; `supabase/tests/creator_poll_services.sql`; `apps/web/src/lib/creator/audience.ts`, `polls.ts`, `public-view.ts` only if needed, their tests; `registry.ts` (decision 14 only); `apps/web/src/lib/env.ts`, `env.test.ts`; `database.types.ts` by hand (changed signatures only); the done note.
- **Do not touch:** applied migrations; other SQL tests; `settings.ts`, `rate-limit.ts`, `turns.ts`, Gatekeeper and moderation code; pages and routes; `package.json`; `.env.local`, `.env.development.local`. A dice job is working in this repository at the same time and also edits `database.types.ts`: re-read before each edit, change only your own lines, never rewrite the file, never revert what you did not write.
- **Database:** verify only inside one transaction that rolls back: `(echo "begin;"; cat supabase/migrations/20261123000019_creator_poll_service_fixes.sql; cat supabase/tests/creator_poll_services.sql; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`. Also run `creator_viewer_polls.sql` and `rls_coverage.sql` after your migration in the same way. Never `supabase db reset`, `supabase migration up`, `supabase db push`, or anything that commits. Afterwards the three creator tables must be empty and the old function signatures must still be the ones in the database.
- No network, no model calls, no commits, no `npm run build`.

## Acceptance checks
- [ ] Each of F1 to F13 has a test that fails without its fix; name the test per finding in the done note. For F1, F2, F3, F5, F8 show the mutation or the before/after you used.
- [ ] No old overload of a changed function remains; grants and `search_path` asserted for every function in the test.
- [ ] Focused creator tests, the full suite and `npm run typecheck` pass (paste totals); `npx openspec validate creator-mode-and-viewer-polls` exits 0.

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-creator-polls-part3-services.md`: per finding, what changed (file and function) and the test that proves it; real check output; new function signatures; what changed for the routes part (cookie name, `castVote` and snapshot signatures); anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None. The Manager applies the migration locally after reading it; review 2 goes to the same independent reviewer.

## Round 3 (Manager, 5:23 PM, after re-review 1): tests only
Re-review 1 found F1 to F13 closed in code and two blind tests. Fix exactly these, change no function:
- **N1.** In `supabase/tests/creator_poll_services.sql` the check that a snapshot writes nothing (around lines 324 to 327) can never fail, because an earlier call in the same transaction already locked that poll row and a second lock leaves `xmax` unchanged. Make the check on a poll row that nothing in the transaction has locked or written since it was created as it stands (create a fresh open poll for it if needed), and show that the test now fails when the snapshot is changed to always lock and settle (scratch copy of the migration, rolled back), then passes on the real migration.
- **N3.** Add a test to `polls.test.ts`: a vote result with an extra top-level key is answered `unconfirmed`. Show it fails when the top-level `.strict()` on the vote result schema is removed.
- **N2 is decided, no change:** `confirm_creator_poll` keeps its signature. It requires the caller to be the poll's creator and a member of the poll's own story, and `confirmPoll` checks the story before calling it. Decision 2 above is narrowed to: every function added or changed in migration 019 is story-scoped.
Checks: the rolled-back SQL run with migration 019 as before, `npx vitest run src/lib/creator`, full suite, typecheck. Append a short "Round 3" section to the done note with the two before/after results.
