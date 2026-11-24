# Review: creator polls part 4a, public routes (tasks 3.5, 3.6, 3.7)

**Reviewer:** Claude Opus 5.5 subagent (a different model from the author, Claude Sonnet 5.5)  **Date:** 2026-11-22
**Brief:** `handoffs/2026-11-22-reviewer-creator-polls-part4a-public-routes.md`  **Builder note:** `handoffs/2026-11-22-done-creator-polls-part4a-public-routes.md`

## Summary
The authorization core is sound. Tokens are hashed the same way at rotation and at lookup, and they never reach a response, a redirect, a cookie or an error. The audience cookie is verified against the creator's current viewer-token hash on every request. The `s`, `c` and path ids cannot cross stories or creators. The overlay has no cookie and no vote path. The rules for "current" and the status map leak nothing.

Two findings should be fixed before these routes are exposed:
- **F1:** Sentry can capture link tokens.
- **F2:** the overlay feed's rate limit is keyed by IP instead of by overlay token, which differs from the design and makes overlays get 429s in normal use.

The rest are smaller fixes, test gaps and owner decisions.

## Findings, ranked

### F1. Link tokens can reach Sentry (fix-now, before any Sentry DSN is set in an environment that serves these routes)
`apps/web/instrumentation-client.ts:3`, `apps/web/sentry.server.config.ts:3`, `apps/web/sentry.edge.config.ts:3`, `apps/web/instrumentation.ts:16`.

All three `Sentry.init` calls set only `dsn` and `tracesSampleRate: 0`. None has a `beforeSend`, `beforeBreadcrumb` or URL scrubbing. `tracesSampleRate: 0` stops transactions, but error events still go out once a DSN is set:
- **Client (browser) runtime:** any error on `/overlay/<token>` sends the page URL, which contains the raw overlay token. Navigation and fetch breadcrumbs also carry `/api/creator/overlay/<token>`, and every 2-second poll adds a fetch breadcrumb.
- **Server and edge runtimes:** `onRequestError` calls `captureRequestError` with the request path. An uncaught error while rendering `/overlay/<token>` sends the token. The `/viewers/<token>` join handler catches its own errors, so it is exposed only if something throws outside that catch.

This breaks the spec line "redact token URLs from logs" (`specs/creator-viewer-links/spec.md:26`). It is real only when `SENTRY_DSN` or `NEXT_PUBLIC_SENTRY_DSN` is set. `.env.example` leaves both empty ("Sentry stays fully disabled"). I did not read the real env files, which the brief forbids.

**Smallest correct fix:** one shared scrubber module used by all three inits:
- It replaces the path segment after `/viewers/`, `/overlay/` and `/api/creator/overlay/` with `[redacted]`.
- It covers `event.request.url`, `event.transaction` and breadcrumb `data.url`, `data.from` and `data.to`.
- It is wired in as `beforeSend`, `beforeBreadcrumb` and `beforeSendTransaction`. The last one guards against a future change to the sample rate.

Add a unit test of the scrubber.

### F2. Overlay feed rate limit is keyed by IP, not by overlay token (fix-now)
`apps/web/src/app/api/creator/overlay/[token]/route.ts:21` calls `assertWithinRateLimit('creator_public_read', await callerIp())`. The design says `creator_public_read` is "60/min/verified session-or-overlay token" (design.md line 62, suggested policies).

One overlay polls every 2 seconds, which is 30 requests a minute. Two overlay sources, or the overlay plus a preview tab behind the same streamer IP, reach 60 a minute and start getting 429s. Every overlay viewer behind a shared NAT shares one budget.

The limit also runs before the token is resolved. That is fine for cost, but the key should be the verified token hash (`resolved.tokenHash`) after resolution, or both keys. The test does not assert the key (`overlay.test.ts` mocks the limiter without checking its arguments).

A related but lesser point is the snapshot route (`polls/[pollId]/route.ts:25`). It keys by browserId, which matches "session", but two viewer tabs in one browser sit at exactly 60 a minute, so any jitter gives a 429. Consider an allowance a little above twice the polling rate, which is an owner-decision on the number.

### F3. Vote route reads the whole body before the 256-byte check, and no test notices the check removed (fix-now, small)
`apps/web/src/app/api/creator/polls/[pollId]/vote/route.ts:67-68`. `await request.text()` buffers the entire body, then compares its length to `MAX_BODY_BYTES`. The brief asks for "size-limited before parsing". JSON parsing does come after the check, but the read itself is unbounded.

Fix: reject first when the `content-length` header is over 256 bytes, then keep the post-read check for chunked bodies. Or read the stream with a byte cap.

**Mutation M6:** deleting the line 68 check left `poll-routes.test.ts` passing. The 300-character test option is rejected by the schema's `.max(64)` instead. Add a test whose body is over 256 bytes but whose `optionId` is valid (for example padded whitespace or a long ignored key), and assert 400 before parse.

### F4. Same-origin check behind a proxy (owner-decision, needs a deployed check)
`vote/route.ts:59` refuses when `origin === null || origin !== new URL(request.url).origin`. The comparison is exact: a missing Origin, `null`, or a different scheme or port is refused with 403. It fails closed, so it is safe.

On Cloudflare (OpenNext) or Vercel, if `request.url` carries an internal host or `http:` scheme while the browser sends `https://public-host`, every vote gets 403. That is a working-feature risk, not a security one. Nobody has run a browser check (Manager evidence).

Options:
- (a) Verify on the deployed target before launch.
- (b) Compare against a configured public origin (`NEXT_PUBLIC_SITE_URL` or similar) as well as the request origin.

There is no test for an origin that differs only by scheme or port. The existing `null` and `evil` cases cover the refusal path.

### F5. Rate limits on snapshot and vote run after database work (owner-decision)
`polls/[pollId]/route.ts:25` and `vote/route.ts:93-94` apply their limits after `verifyViewerRequest`. That call does two database reads: the current viewer hash and `creatorMayServe`. The vote route also resolves `current` and computes the digest first.

The design requires "before any work" only for join. Join does it right: `viewers/[token]/route.ts:30` is the first statement. Keying by verified identity means verifying first, so this is defensible. The cost is that unauthenticated floods with forged cookies hit the database unthrottled. A cheap per-IP pre-limit would close it.

### F6. Join test gaps on ordering and invalid-cookie replacement (fix-now, tests only)
- **Mutation M11:** moving `viewer_join` after `resolveLinkToken` left `viewer-routes.test.ts` passing. Nothing asserts that the limit runs before the token lookup.
- **Mutation M12:** keeping an invalid `sf_viewer_id` instead of replacing it also left the tests passing. The route is correct by reading (`parseBrowserId` then a fresh id), but it is not protected.
- No route test asserts the cookie attributes (HttpOnly, Secure except on localhost, SameSite=Lax, Path=/, Max-Age 30 days). The code (`audienceCookieOptions`) is correct by reading.

### F7. Vote rate key in sign-in mode (owner-decision, low)
`vote/route.ts:85-93` always computes the rate-limit digest from the browser id, with `userId: null`. The design says the key is the "scoped identity". In sign-in mode a signed-in user can vote from several browsers, each with its own budget.

The ballot uniqueness is enforced by the database, so this affects the throttle only. It is acceptable if the owner agrees.

### F8. Link-create rate key (owner-decision, low)
`apps/web/src/lib/creator/links.ts:87` keys `creator_link_create` by `actorId` only. The design says creator+story. A creator with several stories shares one budget of 20 an hour. This is harmless, but it differs from the design and from what the done note tells the next part.

### F9. Client components (not blocking; tests recommended)
- `overlay-client.tsx` never stops polling on `closed`. The brief says the refresh stops on a terminal state. This is harmless for an overlay that must pick up the next poll, so the brief wording or the behaviour should be settled (owner-decision).
- `viewer-client.tsx` stops for good once it sees `closed`, so a newer poll opened later is not seen until reload. This matches the brief, but it is probably not what a live audience wants (owner-decision).

Both render all poll text as React text. Neither loads anything external. The vote is never retried automatically. `sign_in_required` and `unconfirmed` are handled, and 403 clears the content.

Suggested tests: the timer stops or continues per state; a 403 clears the poll; a failure shows "Unavailable, trying again." and keeps polling; no second POST after a vote failure. Testing these needs a jsdom or React Testing Library setup, which the project does not have for these files. Tasks 3.7 "lazy close" and "denied-content clearing" are therefore tested at route level only, as the builder stated.

### F10. Equivalent mutant, for the record (no action)
**Mutation M16:** taking `userId` from the body went unnoticed, but it cannot be reached, because `.strict()` rejects any extra key, and mutation M5 shows that is tested. The user id comes only from `supabase.auth.getUser()`. No finding.

## Answers to the brief's questions
1. **Tokens.**
   - Viewer tokens are hashed with `hashLinkToken`, which uses the secret, at rotation and at lookup. Overlay tokens are hashed with plain SHA-256 after a shape check, also at both points (`links.ts:141-145`). The hashes match. Without the secret, viewer links answer 503 and overlay links still work.
   - An unkeyed SHA-256 of a 32-byte random token is acceptable: there is no dictionary to search, and 256 bits of preimage resistance.
   - The token never reaches a body, redirect (303 to `/viewers?s=&c=`), cookie, thrown error (`rpc` errors name the function only) or the app's logs. Sentry is the exception: see F1.
   - Unknown, rotated, revoked, wrong-kind and malformed tokens all give `not_found`, then the same plain 404 at join and the same 403 `{error:'denied'}` at the overlay. Mutations M9, M10 and M13 are caught.
2. **Tooling leakage.** Real when a DSN is set; see F1. The app has no other request logging (I checked the routes' catch blocks and `proxy.ts`). Overlay polling sends no Referer: the page sets `Referrer-Policy: no-referrer` through `next.config.ts` headers and through metadata, and it fetches its own origin.
3. **Join.**
   - The rate limit comes first (correct, but untested, M11).
   - Not-found answers are identical (tested, M13).
   - A valid browser id is kept (tested). An invalid one is replaced (correct, untested, M12).
   - Cookie attributes are correct by reading but not asserted.
   - The answer is a 303 with no token in it, and 503 without the secret (tested).
4. **Snapshot and vote.**
   - The cookie is verified against the current hash on every request (M2 and M15 caught).
   - `s` and `c` only select the cookie. The HMAC binds story, creator, token hash and browser id, and the SQL scopes by story and creator.
   - `current` means the latest open poll. A vote that names options of a poll the viewer did not see fails on option-id mismatch (refused_poll).
   - The origin comparison is exact (M1 caught); see F4 for proxies.
   - The body schema is strict (M5 caught); see F3 for the size check.
   - The user id comes only from the session. Both limits run before `castVote` (M3 and M4 caught). No refusal path calls `castVote` (asserted in tests).
5. **Status map.** Sound. Unknown outcomes become refused_poll. Outcomes reach only holders of a verified cookie and reveal poll state, not whether a story or creator exists. Unverified requests all get 403 denied.
6. **Overlay.**
   - It sets and reads no cookie (tested) and has no vote path.
   - It checks `creatorMayServe('overlay')` (M14 caught). The dependency chain covers polls and links, and `readPollSnapshot` checks the polls plugin again.
   - It returns the public four-key shape. It loads nothing external: fonts are self-hosted by next/font. Everything renders as text.
7. **Headers.**
   - Every route handler response, including 404, 403, 429, 503 and 500, gets no-store and no-referrer through `public-http.ts` (M8 caught, 14 tests). The join route's 303 does too (tested).
   - The `next.config.ts` `headers()` block covers `/viewers`, `/viewers/:path*` and `/overlay/:path*`. It is valid Next 16 syntax and touches no other route.
   - OpenNext Cloudflare applies `headers()` from the routes manifest. I did not verify this by running, since a build is forbidden; the Manager's build result is in STATUS.
   - `proxy.ts` needed no change: it only refreshes the session and never redirects, so signed-out visitors reach these paths.
8. **Link service.**
   - The actor id comes from the caller. Rotate runs the access check first. The raw token is returned once, on success only. The rate limit is keyed per actor (F8).
   - It is acceptable that `revokeLink` has no access check, because the database requires actor = creator and revocation only reduces exposure.
   - Nothing outside `links.ts` and the approved SQL functions reads the hash columns (I searched `src`).
9. **Client components.** See F9. They are not blocking.
10. **Tests.**
    - The tests import the real handlers and mock only the services.
    - Not noticed: removing the 256-byte check (M6), moving the join limit (M11), and replacing an invalid browser id (M12).
    - Noticed: removing the origin check, cookie verification, either vote limit, the strict schema, identical not-found, no-store, the wrong-kind or current checks, overlay or viewer access, or the snapshot limit.
    - The N4 SQL case is sound by reading: the xmin and xmax comparison would change under a `FOR UPDATE`. It passes by running. I did not rerun the earlier lock mutations, because that needs a function redefined inside a transaction; not done.
11. **Constraint 1 and task ticks.**
    - The widened slug test passes and found no slug literal outside `registry.ts`.
    - I saw no genre, universe or media branch in the new files.
    - The ticks on tasks 3.5 to 3.7 are accurate for the routes, the casual-repeat and sign-in advisory text (`viewer-client.tsx:148-153`) and the 1280x720 scaling. The client-side parts of 3.7 are tested at route level only (F9).

## Checks run (real output)
| Command (from `apps/web`) | Result |
|---|---|
| `npx vitest run src/lib/creator` | 8 files, 139 tests passed, exit 0 |
| `npm test -- --configLoader native --pool threads` | 133 files, 1676 tests passed, exit 0 |
| `npm run typecheck` | `tsc --noEmit`, exit 0 |
| `supabase/tests/creator_poll_services.sql` in a rolled-back transaction (psql in `supabase_db_storyforge`) | `NOTICE: creator_poll_services.sql: all checks passed` (plus nested-transaction warnings), exit 0; afterwards creator_polls 0, creator_poll_votes 0, creator_viewer_links 0 |

**Mutation runs.** Temporary in-place edits, each running only the named test file and then restoring automatically. Every file was restored and its SHA-256 matched the backup taken beforehand. Backups are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\backup`. The runner is `...\scratchpad\mutate.mjs`.
```
M1 vote origin check removed: caught (1 failed); restored=true
M2 audience cookie verification removed: caught (2 failed); restored=true
M3 viewer_vote limit removed: caught (2 failed); restored=true
M4 viewer_vote_ip limit removed: caught (2 failed); restored=true
M5 .strict() removed from body schema: caught (1 failed); restored=true
M6 256-byte body limit removed: NOT NOTICED (tests pass); restored=true
M7 snapshot creator_public_read limit removed: caught (2 failed); restored=true
M8 no-store header changed: caught (14 failed); restored=true
M9 resolve: wrong-kind check removed: caught (1 failed); restored=true
M10 resolve: current check removed: caught (1 failed); restored=true
M11 join rate limit moved after token lookup: NOT NOTICED (tests pass); restored=true
M12 join keeps an invalid browser id: NOT NOTICED (tests pass); restored=true
M13 join not-found answers 403 instead of identical 404: caught (1 failed); restored=true
M14 overlay creatorMayServe removed: (first attempt left a syntax error; rerun as `if (false) {`) Tests 2 failed | 3 passed; restored=True
M15 snapshot re-check of creator access removed: caught (1 failed); restored=true
M16 vote userId taken from body: NOT NOTICED, but an equivalent mutant (unreachable because of .strict()); restored=true
```
After the runs, all seven files matched their recorded hashes. `git diff --stat -- next.config.ts` still shows only the builder's 14 added lines, which I did not touch.

## Verified by running vs by reading
- **By running:** the three test commands; the SQL file in a rolled-back transaction, with empty tables afterwards; the 16 mutations above; the slug test (part of the suite).
- **By reading:**
  - token hashing and the identical answers for bad tokens;
  - the cookie binding and the `s`/`c`/path-id isolation;
  - the resolution of `current`;
  - the status map's leakage;
  - the Sentry exposure (F1);
  - the Referer behaviour;
  - the cookie attributes;
  - the `next.config.ts` headers;
  - `proxy.ts`;
  - the link service;
  - the client components;
  - the N4 soundness;
  - the task ticks.
- **Not done:**
  - a browser check of the pages or the deployed origin comparison (forbidden: no dev server);
  - an OpenNext build check of the config headers (forbidden: no build);
  - a rerun of the earlier snapshot-lock mutations, which needs a function redefined;
  - reading the real env files to see whether a Sentry DSN is set (forbidden).

Verdict: CHANGES NEEDED (F1 Sentry token scrubbing and F2 overlay rate-limit key are fix-now; F3 and F6 are small fix-now items; F4, F5, F7, F8 and F9 are owner-decisions).

---

## Re-review 1 (round 2, Codex) - 2026-11-22

Reviewer: Claude Opus (author of review 1). Brief: `handoffs/2026-11-22-reviewer-creator-polls-part4a-rereview1.md`. Judged against the nine Manager decisions in `handoffs/2026-11-22-builder-creator-polls-part4a-round2.md`.

### Status per finding

| # | Status | Evidence |
|---|---|---|
| F1 Sentry token scrubbing | **Closed** | `src/lib/sentry-scrub.ts` recursively rewrites every string in events, transactions and breadcrumbs (`TOKEN_PATH`, line 3). The hooks are spread into all three `Sentry.init` calls, and `instrumentation.ts` `onRequestError` adds `scrubSentry` as a scope event processor. R11 and R13 caught. All runtimes run `tracesSampleRate: 0` with no replay integration, so the only payloads are error events and breadcrumbs, and both are covered. `/viewers?s=&c=` stays readable. |
| F2 overlay key / snapshot headroom | **Closed** | Overlay `creator_public_read` is keyed by the sha256 of the presented token and runs before the lookup (`overlay/[token]/route.ts:25`); the limit is 120 a minute (`rate-limit.ts:69`). R6 and R7 caught. |
| F3 body read before size check | **Closed** | `readLimitedBody` (`public-http.ts:75-103`) refuses on Content-Length and caps the stream. M6 rerun as R1 (header precheck) and R2 (stream cap): both caught. |
| F4 origin behind proxy | **Closed** per decision 4 | `isSameOrigin` (`public-http.ts:64-72`) compares the parsed Origin host with the first `x-forwarded-host` value, else `Host`. R9 and R10 caught. |
| F5 limits after DB reads | **Closed** | `creator_public_ip` by address is the first check in snapshot (`polls/[pollId]/route.ts:23`), vote (`vote/route.ts:65`, after the header-only origin check) and overlay (`overlay/[token]/route.ts:23`). R3, R4 and R5 caught. |
| F6 join test gaps | **Closed** | M11 and M12 rerun: both caught now. |
| F7 vote key in sign-in mode | No change, per decision 6 | Unchanged. |
| F8 link-create key | **Closed** | `links.ts:87` keys by `${actorId}:${storyId}`; R17 caught. `links.ts` is untracked, so there is no git diff. By reading, the export set is the one the creator screens use. |
| F9 client refresh | **Closed** per decision 8 | `poll-refresh.ts` is pure. Both components route all poll state through `nextPollRefresh` and clear their timers on unmount. A vote is never retried, and denied clears the poll. R14, R15 and R16 caught. |
| F10 | n/a (equivalent mutant) | |

### Answers to the brief

- **Scrubber (Q2).**
  - Covered: absolute URLs, relative paths, a trailing slash, query and fragment boundaries, nested span or context data, `Referer`, and breadcrumb `from`/`to`/`url`.
  - Missed: percent-encoded `%2Fviewers%2F<token>` (N2). No current code produces it.
  - Over-redaction of unrelated `/viewers/x` or `/overlay/x` paths is harmless.
  - The drop to `null` happens only when reading the payload throws (a throwing getter). Such a payload cannot be scrubbed safely, so dropping it is the right choice.
- **Origin (Q3).** Trusting `x-forwarded-host` is sound: a victim's browser cannot set it cross-site, and a direct client could forge `Origin` anyway.
  - Multiple values: the first value is used (R10).
  - IPv6: `[::1]:3000` matches.
  - Absent `Host`, or an empty forwarded value: the vote is refused.
  - Mixed case, and a default port on only one side: refused, because only the Origin side is normalized by `URL`. This fails closed (N3).
- **Rate-limit order (Q4).**
  - Snapshot: ip limit, cookie check (HMAC before any database read), then the read limit keyed `story:creator:browser`.
  - Vote: origin (headers only), `creator_public_ip`, `viewer_vote_ip`, cookie check, body, current-poll read, `viewer_vote`, then the cast.
  - Overlay: ip limit, token-hash read limit, then the lookup.
  - Nothing unthrottled reaches the database beyond the counter upsert.
  - One address can create about 1200 token-hash counter rows a minute, and `rate_limit_counters` is never pruned (N1).
  - About 40 viewers behind one NAT fit in 1200 a minute.
- **Body limit (Q5).**
  - Correct for a missing, `NaN` or huge Content-Length.
  - Chunked bodies are capped, and the reader is cancelled.
  - Multi-byte characters are decoded once, after the whole body is collected.
  - No body gives `''`, which returns 400.
  - The 256-byte cap fits the largest valid body (about 80 bytes); R19 caught.
- **Refresh module (Q6).** Every transition matches decision 8:
  - open: 2 s;
  - closed or cancelled: keeps the result, 10 s;
  - no poll: keeps the last result marked closed, 10 s;
  - denied: clears the content, 10 s;
  - failed: unavailable, at the current pace.
- **links.ts (Q7).** Only the key changed; the exports are intact.
- **Mutations (Q8).** I ran 21; one was not noticed (R12, N5).

### New findings (ranked)

| # | Sev | Where | Finding | Mark |
|---|---|---|---|---|
| N1 | Low-Med | `src/lib/request-ip.ts:17-28`; `supabase/migrations/20260824000006_rate_limiting.sql` | The address limit that now bounds all public traffic trusts the first `x-forwarded-for` entry and falls back to one shared `unknown` bucket. It is sound only behind a proxy that overwrites XFF (Vercel does). Combined with the token-hash key and no pruning of `rate_limit_counters`, counter rows grow without bound under XFF rotation. These are existing gaps that round 2 now leans on. | owner-decision (confirm the deploy proxy overwrites XFF; add a counter prune job) |
| N2 | Low | `src/lib/sentry-scrub.ts:3` | Percent-encoded path forms are not matched. There is no current producer. | owner-decision |
| N3 | Low | `src/lib/creator/public-http.ts:68` | The header side is not lowercased or port-normalized, so an unusual proxy causes false refusals. Fails closed. | fix-now if cheap (`new URL('http://' + h).host`), else accept |
| N4 | Low | `src/lib/creator/poll-refresh.ts:16-19` | A malformed snapshot counts as "no poll" (the last result shows as closed) rather than "unavailable". | owner-decision |
| N5 | Low | `src/lib/sentry-scrub.test.ts:54-58` | The wiring test only checks that the source contains `...sentryScrubHooks`, so a later `beforeSend` override in the same init goes unnoticed (R12). | fix-now (test only) |
| N6 | Info | `src/lib/sentry-scrub.ts:13` | Non-plain objects pass through unscrubbed. The SDK normalizes events before `beforeSend`, so the risk is low. | none |

### Real output (ran)

From `apps/web`:

```
npx vitest run src/lib/creator src/lib/rate-limit.test.ts src/lib/sentry-scrub.test.ts --configLoader native --pool threads
exit=0   Test Files 11 passed (11)   Tests 209 passed (209)

npm test -- --configLoader native --pool threads
exit=0   Test Files 138 passed (138)   Tests 1770 passed (1770)

npm run typecheck
exit=0   > tsc --noEmit
```

Mutations are temporary in-place edits, each restored and verified by SHA-256. The runner is `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\rr1.mjs`.

```
R1 (M6a) Content-Length precheck removed: caught (1 failed); restored=true
R2 (M6b) stream byte cap removed: caught (non-zero exit); restored=true
M11 join rate limit moved after token lookup: caught (1 failed); restored=true
M12 join keeps an invalid browser id: caught (1 failed); restored=true
R3 snapshot creator_public_ip removed: caught (3 failed); restored=true
R4 overlay creator_public_ip removed: caught (1 failed); restored=true
R5 vote creator_public_ip removed: caught (2 failed); restored=true
R6 overlay read key = raw token: caught (1 failed); restored=true
R7 overlay creator_public_read moved after lookup: caught (1 failed); restored=true
R8 snapshot read key loses story/creator scope: caught (1 failed); restored=true
R9 origin ignores x-forwarded-host: caught (4 failed); restored=true
R10 origin uses last forwarded value: caught (3 failed); restored=true
R11 onRequestError event processor removed: caught (1 failed); restored=true
R12 server init overrides beforeSend after spread: NOT NOTICED (tests pass); restored=true
R13 scrubber drops viewers family: caught (7 failed); restored=true
R14 refresh: denied keeps poll: caught (2 failed); restored=true
R15 refresh: failed resets pace to 2s: caught (2 failed); restored=true
R16 refresh: no-poll drops last result: caught (3 failed); restored=true
R17 links key back to actor only: caught (1 failed); restored=true
R18 creator_public_ip limit 1200 -> 12000: caught (1 failed); restored=true
R19 vote body cap 256 -> 4096: caught (4 failed); restored=true
all-hashes-unchanged=True   (11 target files hashed before and after)
```

### Ran versus read

- **Ran:** the focused tests, the full suite, typecheck, and 21 mutations with the hash check.
- **Read only:**
  - the Sentry wiring and the absence of replay;
  - the `isSameOrigin` and `readLimitedBody` edge cases;
  - the components' timer cleanup and that a vote is never retried;
  - the `links.ts` exports;
  - counter pruning;
  - the `request-ip.ts` trust model.
- **Not done:** a browser or deployed-proxy check and a live Sentry capture (no dev server, network or env reads allowed).

No source, spec, test or config file was left changed.

Verdict: APPROVE (F1 to F9 closed or settled by decision; N1 to N6 are low and do not block: N3 and N5 are optional fix-now items, the rest are owner-decisions).
