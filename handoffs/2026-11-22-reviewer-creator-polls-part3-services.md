# Handoff: review creator mode, part 3 (viewer links, polls, votes and the public view, server side)

**From:** Manager  **To:** Reviewer (a different model than the author, Claude Sonnet)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 3.1, 3.3, 3.4 and their database functions, review 1

## Goal
Decide whether the link, poll, vote and public-view services are correct and cannot be used to vote twice, vote late, read something private, act as another creator, or forge an audience session. This is a correctness review of our own application code, migration and tests. The next part adds the public routes on top of this, so anything wrong here becomes reachable from the internet then.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-part3-services.md` (the brief with seven binding Manager decisions and the Manager note at its end) and `handoffs/2026-11-22-done-creator-polls-part3-services.md` (including the choices the builder made where the brief was open)
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 2 to 5 and 7 and the Manager amendments at its end; the specs for viewer links, viewer polls and stream overlay
- `supabase/migrations/20261123000018_creator_poll_services.sql`, `supabase/tests/creator_poll_services.sql`; for context `20261123000014`, `…015`, `…017` (tables, guards, `confirm_creator_poll`, the vote trigger)
- `apps/web/src/lib/creator/audience.ts`, `polls.ts`, `public-view.ts` and their tests; `registry.ts` and `settings.ts` (part 2, already approved) as they are used; the new declarations in `apps/web/src/lib/supabase/database.types.ts`; `apps/web/.env.example`
- `CLAUDE.md` constraints 1 and 5

## Manager evidence (local database, about 4:55 PM)
`supabase migration up` applied `20261123000018` only. `creator_poll_services.sql` exits 0 (it prints no success notice: it is one block of assertions that raise on failure; confirm it really executes them). `creator_viewer_polls.sql` (four notices), `creator_settings.sql`, `rls_coverage.sql` and the eleven older SQL tests exit 0. Local advisors: no issues. After the tests, `creator_polls`, `creator_viewer_links` and `creator_poll_votes` are empty. App suite 1597 of 1597 (129 files), typecheck clean.

## Questions to answer
1. **Functions.** For each of the seventeen new functions: security mode, `search_path`, grants (none for `public`, `anon`, `authenticated`), what it verifies about story, creator, turn, entity and poll, and what it returns to a caller who is not entitled. Are the helper functions safe to be callable by the service role only, and can any be used to read or change another story's data by passing mismatched ids?
2. **One vote per viewer.** Trace a vote from `castVote` to the row: can one voter digest vote twice, change its vote, or vote after the deadline, including through races (two votes at once, a vote racing a close, a vote racing a cancel)? Does the function agree with the part 1 trigger and unique key, and is the tally the same everywhere it is computed (close, snapshot, creator read, confirmation)?
3. **Lifecycle.** Draft, open, closed, cancelled: can content, options, sign-in mode or deadline change after open? Is the deadline taken from database time? Is opening and confirming refused on a locked, generating, validating or published turn while votes continue? Does a published turn, or a creator who lost the flag, membership or entity control, cancel the poll on the next read and refuse votes and confirmation? Can a poll be opened for an entity the creator does not control, or two polls be open for the same creator, turn and entity?
4. **Tokens.** Is the raw token ever stored, returned after creation, or logged? Are viewer and overlay tokens independent (rotate or revoke one, the other still works; polls and votes unchanged)? What does `resolve_creator_link_token` return for an unknown, rotated or revoked hash, and can it be used to enumerate anything? Is the lookup by indexed hash, and where is the constant-time comparison actually needed and done?
5. **Audience cookies and digests.** With `CREATOR_SESSION_SECRET` missing or short, does everything report unavailable with no fallback secret? Can a cookie be forged, replayed for another story or creator, or kept working after the viewer token is rotated? Is every comparison constant-time over equal-length buffers (what happens with unequal lengths)? Does the voter digest exclude the token, differ per story and creator, and use the user id in sign-in mode? Is HMAC input unambiguous (separators or length prefixes, so two different inputs cannot collide)? Are random values from a cryptographic source with enough bytes?
6. **Public view.** Is the result exactly the four keys with exact nested keys, built field by field and validated strictly? Is a draft's text ever returned? Does the module import any private loader? Could the snapshot function itself leak anything beyond title, options, counts and status to this module?
7. **Actor identity and access.** Does every service take the actor id as a parameter and call the part 2 access check before each database call, for the right plugin? Is there any slug literal in a condition outside `registry.ts`? The builder finds the polls plugin by looking for a `defaultDurationSeconds` key in registry defaults: is that acceptable or brittle, and what should it be instead?
8. **The builder's own choices** (listed in its done note: case-insensitive duplicate options, `invalid_choice` when a unique winner exists and another option is passed, `choice_required` on tie or zero, no TypeScript wrapper for rotate, revoke and resolve, no `env.ts` change): any of them wrong against the spec or unsafe? Which belong to the next part?
9. **Tests.** Does the SQL test use real roles and real time comparisons, and does it execute (it prints nothing)? Which tests fail if the one-vote rule, the deadline check, the token hashing, the cookie signature check, or the strict public schema were removed? Name any that would not. Is anything asserted only against a fake that imitates the database?
10. Hand-edited types match the migration? Tasks 3.1, 3.3, 3.4 accurate (3.1 mentions `env.ts`, which was not touched)? Anything in the earlier parts' SQL tests that this migration should have updated?

## Scope
- **Do:** read; run `npx vitest run src/lib/creator`, the full suite (`npm test`) and `npm run typecheck` from `apps/web`. You may run the existing SQL test files and your own probes against the local database only inside a transaction that you roll back (`docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q < file`, files beginning with `begin;` and ending with `rollback;`). Mutation checks of SQL functions are welcome if done the same way. Write only under `handoffs/` and the session scratch directory.
- **Do not:** edit any source, spec, migration, test or config file; run `supabase db reset`, `supabase migration up`, `supabase db push`, anything that commits to the database, `npm run build`, model or network calls, git commit; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part3-services-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, what was verified by running versus by reading, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
