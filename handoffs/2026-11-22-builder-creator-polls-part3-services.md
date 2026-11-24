# Handoff: creator mode, part 3: viewer links, polls, votes and the public view (server side)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 3.1, 3.3, 3.4 and the database functions they need

**Do not start until parts 1 and 2 are approved:** the Manager dispatches this only then. If their review notes do not both end in APPROVE, stop and say so.

## Goal
Everything the server needs so a creator can make a viewer link and an overlay link, run a poll on their character's next action, and have anonymous or signed-in viewers vote once each, with a public view that exposes nothing but the poll. No pages, routes or UI in this part: services, database functions and tests.

## Read first
- `openspec/changes/creator-mode-and-viewer-polls/design.md` sections 2 to 5 and 7 and "Manager amendments made during the build of part 1"; `specs/creator-viewer-links/spec.md`, `specs/creator-viewer-polls/spec.md`, `specs/creator-stream-overlay/spec.md`; tasks 3.1, 3.3, 3.4
- Part 1: `supabase/migrations/20261123000014_creator_viewer_polls.sql` and `…015` (tables, `guard_creator_poll`, `confirm_creator_poll`), `supabase/tests/creator_viewer_polls.sql`, `handoffs/2026-11-22-done-creator-polls-part1-schema.md` and its review note
- Part 2: `apps/web/src/lib/creator/registry.ts`, `settings.ts` (the effective-access function), `apps/web/src/lib/rate-limit.ts`, `handoffs/2026-11-22-done-creator-polls-part2-settings.md` and its review note
- `apps/web/src/lib/engine/turns.ts`: the confirmation wrapper from part 1
- How the app reads cookies and the signed-in user: `apps/web/src/lib/supabase/server.ts`, `requireUser`, and `node_modules/next/dist/docs/` for `cookies()` (async in this Next.js version)
- `CLAUDE.md` constraints 1 and 5

## Manager decisions (binding)
1. **Database functions** in a new migration `supabase/migrations/20261123000018_creator_poll_services.sql`, all security definer with a fixed `search_path`, execute revoked from `public`, `anon`, `authenticated` and granted to `service_role` only: create-or-rotate and revoke for the viewer token and, independently, the overlay token (they store SHA-256 hashes; the raw token is generated in TypeScript and never stored); resolve a token hash to the minimum needed (story, creator, which kind, whether current); create a draft poll; open it (freezing title, options, sign-in mode and deadline from database time); cast a vote; close early; cancel; and read a snapshot. Vote, close and snapshot lock the poll row and close it lazily when the deadline has passed, freezing counts and a unique positive winner (tie or zero leaves the winner null). A vote after the deadline is refused. The first vote per poll and voter digest counts; the same choice again is success, a different choice is a conflict. Every function re-checks what it can in SQL (row scope, state, deadline, that the creator is still a member with the account flag); the registry-based access check stays in TypeScript and runs before each call.
2. **A locked turn does not cancel a poll.** Opening or confirming is refused while the turn is `locked`, `generating`, `validating` or `published`; an open poll keeps collecting votes until its deadline; a poll whose turn has been published is cancelled on the next read. A creator who loses the flag, membership or control of the entity: further votes and confirmation are refused and the open poll is cancelled on the next read.
3. **Audience identity (3.1)** in `apps/web/src/lib/creator/audience.ts`. One secret, `CREATOR_SESSION_SECRET`, read from the environment: add the name with an empty value and a comment to `apps/web/.env.example`; do not read or print `.env.local`. If the secret is missing or shorter than 32 characters, every audience function reports "unavailable": no default secret, ever. Raw tokens are 32 random bytes, base64url. Two cookies: a stable random browser identity (HttpOnly, Secure except on localhost, SameSite=Lax, 30 days) and a signed audience cookie binding story, creator and the current viewer-token hash. The voter digest is HMAC over a purpose label, story, creator and the browser identity, or the validated user id when the poll requires sign-in; it never includes the token, so rotating the link does not grant a second vote. Signature and hash comparisons are constant-time over fixed-length values. The module takes cookie values and returns cookie values: reading and writing the actual request cookies belongs to the routes in the next part.
4. **Polls service (3.3)** in `apps/web/src/lib/creator/polls.ts`: validation (title and options 1 to 200 characters after trimming, 2 to 5 distinct options with opaque ids, duration 15 to 1800 seconds, default from the member's settings), the calls to the functions above, and confirmation of a closed result through the part 1 wrapper. The creator may edit the winning text before confirming, must choose when there is a tie or no votes, and cannot confirm a cancelled poll. No model call anywhere.
5. **Public view (3.4)** in `apps/web/src/lib/creator/public-view.ts`: built field by field into exactly `{ title, options: [{ id, text }], tallies: [{ optionId, count }], status }` and validated by a strict schema; `null` when there is no public poll; a draft's text is never returned. It takes the snapshot function's result only and imports no story, entity, chapter or rules loader.
6. Rate-limit calls use the policies part 2 added; which route calls which is for the next part, but `polls.ts` applies `creator_poll_start`.
7. RLS: no new table is expected. If you find you need one, stop and ask.

## Scope
- **Do:** the migration; `supabase/tests/creator_poll_services.sql` (new); `apps/web/src/lib/creator/audience.ts`, `polls.ts`, `public-view.ts` and their tests (new); `apps/web/src/lib/supabase/database.types.ts` by hand (the new functions only); `apps/web/.env.example` (one name, empty value); task checkboxes 3.1, 3.3, 3.4 when the TypeScript is complete.
- **Do not touch:** applied migrations and existing SQL tests; `turns.ts`, `gatekeeper.ts`, moderation code; `registry.ts`, `settings.ts`, `rate-limit.ts` except to report a defect; any page, route or component; `package.json`, the lockfile (no new dependency: use Node's `crypto`), campaign folders, `.env.local`, `.env.development.local`. Do not revert anything you did not write.
- **Database:** no Docker in your sandbox. No `supabase` commands, never `supabase db reset`. The Manager applies the migration and runs the SQL test. You cannot run SQL: read it twice; parenthesize any `case` used inside a PL/pgSQL `if` condition; a test that rolls back never runs deferred constraint checks, so force them with `set constraints all immediate` where it matters.
- No network, no commits, no `npm run build`. Tests: `npm test -- --configLoader native --pool threads`. Run file-editing scripts from the project root.

## Acceptance checks
- [ ] SQL test (the Manager runs it): grants and `search_path` of every function; token hashes stored, raw token absent from every table; viewer and overlay tokens rotate and revoke independently, and rotation changes no poll or vote; a stale hash resolves to "not current"; open freezes content and mode (later setting changes do not alter the poll); duplicate options, six options, one option, over-long text and out-of-range duration refused; one vote per digest, same choice idempotent, different choice conflict; a vote after the deadline refused and the next read closes with the same totals; tie and zero votes leave the winner null; open and confirm refused on a locked turn while votes continue; published turn cancels on read; creator losing the flag or membership cancels on read; cross-story ids refused.
- [ ] Audience tests: missing or short secret reports unavailable; a tampered cookie is refused; rejoining through a rotated link yields the same voter digest; two creators' audiences have different digests for the same browser; sign-in mode uses the user id and refuses an unsigned viewer; the digest never changes with the token.
- [ ] Public view tests: exact keys at both levels with secret sentinel values planted in the input row; a draft returns null; no import of private loaders (assert on the module's import list).
- [ ] Polls tests: each validation rule; confirmation outcomes mapped from the part 1 wrapper; cancelled poll cannot confirm; tie requires an explicit choice.
- [ ] Focused files, the full suite and `npm run typecheck` pass (paste totals); `npx openspec validate creator-mode-and-viewer-polls` exits 0.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-part3-services.md` from `~/.agents/templates/done-note.md`: what changed and why, files, tests by name, real check output, the SQL commands for the Manager, anything you could not do as decided, and exactly what the routes and pages in the next part should call.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None for the build. The hosted database is changed only with the owner's approval. Setting `CREATOR_SESSION_SECRET` on any deployed environment is the owner's step.

## Manager note (2026-11-22, after the reviews of parts 1 and 2)
- Migration numbers: `20261123000016` (settings functions) and `20261123000017` (part 1 review fixes) are applied locally. Yours is `20261123000018_creator_poll_services.sql`, written without its own `begin` and `commit` (the Supabase CLI wraps it).
- Part 1's review fixes already put rules in the database that you must build on, not duplicate or weaken: a trigger on `creator_poll_votes` refuses a vote unless the poll is open, database time is before `closes_at` and the option id is known, and refuses every update; `confirm_creator_poll` tallies only votes cast before the deadline for known options; the two token hash columns on `creator_viewer_links` are not readable by signed-in users. Your vote function relies on that trigger and adds the audience checks and the row lock; your snapshot and close functions must tally the same way the confirmation does (share one SQL function for the tally if you can).
- Every function in `settings.ts` that takes an actor id must be given the verified signed-in user's id by its caller. Your services take the actor id as a parameter too and never read it from request data; say so in the done note for the routes in the next part.
- The structural test that no plugin slug appears in a condition outside `registry.ts` scans `src/lib/creator`. Keep your new files passing it.
- If you have Docker, you may verify your SQL without persisting anything: `(echo "begin;"; cat <your migration>; cat <your test file>; echo "rollback;") | docker exec -i supabase_db_storyforge psql -v ON_ERROR_STOP=1 -U postgres -d postgres -q`, then confirm nothing persisted. Never `supabase db reset`, `supabase migration up` or `supabase db push`.
