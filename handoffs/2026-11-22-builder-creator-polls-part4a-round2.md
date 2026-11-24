# Handoff: creator mode, part 4a, round 2: fixes from review 1

**From:** Manager  **To:** Builder (the part 4a author)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 3.5 to 3.7, round 2

## Goal
Close findings F1 to F9 of `handoffs/2026-11-22-done-creator-polls-part4a-public-routes-review.md` (verdict CHANGES NEEDED). Read that note in full first: it has file and line references and the list of 16 mutation checks with the ones the tests missed. The reviewer found the core sound (token handling, cookie binding, cross-creator isolation, headers); these are the gaps. The decisions below settle every item the reviewer left open.

## Manager decisions (binding)
1. **F1, link tokens must not reach error reporting.** Add one shared scrubber (new file `apps/web/src/lib/sentry-scrub.ts`, with a test) that replaces the path segment after `/viewers/`, `/overlay/` and `/api/creator/overlay/` with a fixed placeholder wherever a URL or path can appear in an event, a transaction or a breadcrumb (request URL, transaction name, breadcrumb data URLs, navigation from and to, span descriptions and attributes that hold a URL, the Referer header). Use it as `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb` in all three initialisations (`instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`) and make sure errors captured through `instrumentation.ts` pass through it. It must not throw, must leave every other event field alone, and must keep `/viewers` (no token) readable. Check the installed Sentry SDK's own types for the exact hook signatures and event fields; do not write them from memory. Tests: an event, a transaction and each breadcrumb kind carrying a token come out without it; an unrelated event is unchanged; a malformed event does not throw.
2. **F2 and F5, rate limits in the right place with the right key.** Add one policy to `apps/web/src/lib/rate-limit.ts`: `creator_public_ip`, 1200 per minute, `failClosed: false`, keyed by caller address; raise `creator_public_read` from 60 to 120 per minute (a viewer page refreshes 30 times a minute, and two tabs must not trip it). Then, in order:
   - Snapshot: `creator_public_ip` by address before anything touches the database; then the cookie check; then `creator_public_read` keyed by the verified browser identity scoped to story and creator.
   - Vote: `creator_public_ip` and `viewer_vote_ip` by address before the cookie check; `viewer_vote` by the verified identity after it, as now.
   - Overlay feed: `creator_public_ip` by address first; then `creator_public_read` keyed by the hash of the presented token (computed locally, before the lookup); then the lookup.
   - Join: unchanged (`viewer_join` by address first).
   Update the rate-limit tests for the new policy and number.
3. **F3.** The vote route refuses a body over 256 bytes before reading it whole: check `Content-Length` when present and cap the read when it is absent or wrong. Test both (this was mutation M6).
4. **F4, same-origin check (decided).** Compare hosts, the way Next.js itself guards server actions: the vote is accepted only when the `Origin` header is present, parses as a URL, and its host (including port) equals the first value of `x-forwarded-host` when that header is present, otherwise the `Host` header. Scheme is not compared, because TLS ends at the proxy on Cloudflare and Vercel. Missing, `null` or unparsable `Origin` is refused. Put the comparison in one small pure function with tests: same host, different host, same host with a different port, missing, `null`, forwarded host present and matching, forwarded host present and not matching.
5. **F6, tests only.** Join: the rate limit runs before the token lookup (M11); an invalid browser identity cookie is replaced, a valid one kept (M12); cookie attributes asserted (HttpOnly, Secure except on localhost, SameSite, path, max age) for both cookies.
6. **F7: no change.** The vote limit stays keyed by the browser-scoped identity in both modes; the database enforces one ballot per identity.
7. **F8.** `creator_link_create` is keyed by actor and story together.
8. **F9, refresh behaviour (decided, replaces "until the poll is closed or cancelled" in the first brief).** Both pages are long-lived and must show the next poll without a reload. While a poll is open: refresh every 2 seconds. When the snapshot shows closed, cancelled or no poll: keep the last closed result on screen, and check every 10 seconds for a new poll; return to 2 seconds when one is open. Denied clears the content at once and keeps checking every 10 seconds. A failed request shows "unavailable" and retries at the current pace. A vote is never retried automatically. Move this pacing and state logic out of the two components into one small pure module (new file `apps/web/src/lib/creator/poll-refresh.ts`, no DOM, no timers inside it) and unit test every transition; the components only call it.
9. No slug literal outside `registry.ts`; no migration; no new dependency.

## Scope
- **Do:** the files you wrote in round 1; the new `sentry-scrub.ts`, `poll-refresh.ts` and their tests; the three Sentry initialisation files and `instrumentation.ts` (only to attach the scrubber); `rate-limit.ts` and `rate-limit.test.ts` (decision 2 only); the done note.
- **Do not touch:** `audience.ts`, `polls.ts`, `public-view.ts`, `settings.ts`, `registry.ts`; migrations and SQL tests; `next.config.ts` beyond what round 1 added; `package.json`; `.env.local`, `.env.development.local`. **Another builder is writing the creator's own screens right now** (`apps/web/src/app/settings/creator/`, `apps/web/src/app/stories/[storyId]/creator-panel.tsx`, `creator-actions.ts`, the story `page.tsx`, `user-menu.tsx`) and calls `rotateLink` and `revokeLink`: do not change the exported names, parameters or result shapes of `links.ts`, and do not touch its files. Dice files belong to yet another job.
- No database commands, no network, no model calls, no commits, no `npm run build`, no dev server.

## Acceptance checks
- [ ] For F1, F2, F3, F4, F5 and the three F6 items: a test that fails without the fix. Show it for each (revert the fix in a scratch copy or temporarily, run the test, restore) and paste the result per item.
- [ ] `npx vitest run src/lib/creator src/lib/rate-limit.test.ts src/lib/sentry-scrub.test.ts`, the full suite and `npm run typecheck` pass (paste totals; a failure in a file you did not touch is reported, not fixed); `npx openspec validate creator-mode-and-viewer-polls` from the repository root exits 0.

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-creator-polls-part4a-public-routes.md`: per finding what changed (file and function) and the test that proves it, the before and after results, real check output, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.

## Manager note (7:10 PM): this round is now a Codex Builder job
The original author's session stopped on a usage limit before making any round 2 change (checked: no `sentry-scrub.ts`, no `poll-refresh.ts`, no `creator_public_ip` policy, vote route unchanged). You are a new builder taking the round over; "the files you wrote in round 1" in the Scope section means the round 1 files listed in `handoffs/2026-11-22-done-creator-polls-part4a-public-routes.md`.
- Read round 1's done note and the review note before editing, and `apps/web/AGENTS.md` plus the Next.js 16 docs under `apps/web/node_modules/next/dist/docs/` where a framework behaviour matters.
- Tests in your sandbox: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails there with `spawn EPERM`); focused: `npx vitest run src/lib/creator src/lib/rate-limit.test.ts src/lib/sentry-scrub.test.ts --configLoader native --pool threads`. `npm run typecheck` as usual. No registry access, no Docker, no database commands; no git branch or commit steps.
- Another builder is finishing the creator's own screens in `apps/web/src/app/settings/creator/` and `apps/web/src/app/stories/[storyId]/creator-*.ts(x)` plus small additions to the story `page.tsx` and `user-menu.tsx`. Those files may be incomplete while you work: a typecheck or test failure located only in those files is theirs, report it and do not fix it. Do not change the exported names, parameters or result shapes of `links.ts`.
- Write the "Round 2" section into `handoffs/2026-11-22-done-creator-polls-part4a-public-routes.md` and say plainly what failed or was skipped.
