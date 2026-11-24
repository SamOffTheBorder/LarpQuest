# Handoff: creator mode part 4a, re-review 1

**From:** Manager  **To:** Reviewer (the author of review 1, Claude Opus)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` tasks 3.5 to 3.7, re-review 1

## Goal
Decide whether round 2 closes F1 to F9 of your review and whether it introduced anything new. Round 2 was written by a different builder (Codex, GPT) than round 1 (Claude Sonnet), so read it as new work, not as a patch by someone who knew the code.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-part4a-round2.md`: nine binding Manager decisions and the takeover note at its end. They settle what you left open: F4 the origin check compares the `Origin` host with the first `x-forwarded-host` value, else `Host`, scheme not compared; F5 a new per-address policy `creator_public_ip` (1200 a minute) before any database work; F2 overlay read limit keyed by the hash of the presented token, `creator_public_read` raised to 120; F7 no change; F9 both pages keep checking for the next poll (2 seconds while open, 10 seconds otherwise) with the pacing in a pure module.
- The "Round 2" section of `handoffs/2026-11-22-done-creator-polls-part4a-public-routes.md` (per-finding table, 21 mutation results)
- Changed code under `apps/web`: `instrumentation-client.ts`, `instrumentation.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `src/lib/sentry-scrub.ts` and test; `src/lib/rate-limit.ts` and test; `src/lib/creator/public-http.ts`, `links.ts`, `poll-refresh.ts` and tests; the three route files under `src/app/api/creator/`; `src/app/viewers/viewer-client.tsx`, `src/app/overlay/[token]/overlay-client.tsx`; the route tests

## Questions
1. Status of each of F1 to F9 with evidence.
2. **Scrubber.** Does it cover every place the installed Sentry SDK can put a URL for these three path families on the client, server and edge runtimes (check the SDK's types and integrations, including automatic fetch and navigation breadcrumbs, the transaction name and span attributes of the route, request data on server errors, and session replay if it is enabled)? Any path form it misses (query strings, encoded segments, absolute URLs, a trailing slash)? The builder says unreadable payloads are dropped: can that drop an unrelated legitimate error report, and is dropping the safer choice here? Does it leave `/viewers` and other routes readable?
3. **Origin check.** Is trusting `x-forwarded-host` sound for the purpose (a cross-site request from a victim's browser cannot set it; a direct client forging it gains nothing it does not already have)? Multiple values, mixed case, default ports (`:443`, `:80`) present on one side and absent on the other, IPv6 hosts, an absent `Host`.
4. **Rate-limit order.** For snapshot, vote and overlay: which limits run before the first database read, with which keys; can a request without a valid cookie or with a random overlay token reach the database unthrottled; does the token-hash key let one address create unbounded counter rows, and is the per-address limit enough to bound that? Any legitimate use the new numbers would block?
5. **Body limit.** `readLimitedBody`: correct for a missing, wrong or huge `Content-Length`, chunked bodies, and multi-byte characters at the boundary?
6. **Refresh module.** Every transition in `poll-refresh.ts` against decision 8; do the two components use it for all state, stop timers on unmount, never retry a vote, clear on denied?
7. `links.ts`: only the rate-limit key changed, exports unchanged (the creator screens call it)?
8. Rerun the round 1 mutations that the tests had missed (M6, M11, M12) and any round 2 fix whose removal you most want to see fail. Name anything the tests still do not notice.
9. Anything new that round 2 introduced.

## Scope
Same as review 1: read; from `apps/web` run `npx vitest run src/lib/creator src/lib/rate-limit.test.ts src/lib/sentry-scrub.test.ts --configLoader native --pool threads`, the full suite and `npm run typecheck`; mutation checks on scratch copies or by temporary edits restored and verified by hash; no file left changed. No database commits, no migration loading, no `supabase db reset` / `migration up` / `db push`, no build, no dev server, no network, no env file reads. Other jobs are active in dice files, `universes.ts`, the importer and the creator screens under `app/settings/creator` and `app/stories/[storyId]/creator-*`: a failure located only there is not part of this review. Keep usage low: read what round 2 changed, not the whole feature again.

## Return format
Append a "Re-review 1" section to `handoffs/2026-11-22-done-creator-polls-part4a-public-routes-review.md` (confirm afterwards it is really in the file): status per finding, new findings ranked with `file:line` and fix-now or owner-decision, real output, ran versus read, and a one-line verdict APPROVE or CHANGES NEEDED. Repeat it in your final message.

## Gate
None.
