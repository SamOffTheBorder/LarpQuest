# Done note: creator polls part 4a, public routes

**By:** Builder subagent (Claude Sonnet 5.5)  **Date:** 2026-11-22  **Handoff:** handoffs/2026-11-22-builder-creator-polls-part4a-public-routes.md

## Result
Done: tasks 3.5, 3.6 and 3.7 are built, tested and ticked, and the N4 SQL case passes.

## What was done
- Link service (`apps/web/src/lib/creator/links.ts`): `rotateLink`, `revokeLink`, `resolveLinkToken`, `currentViewerLinkHash`, `isViewerLinkCurrent`, `creatorMayServe`.
- Shared helpers: `public-http.ts` (headers, plain 404/503, 429 with Retry-After, 500), `viewer-session.ts` (`verifyViewerRequest`).
- Routes: `app/viewers/[token]/route.ts` (join), `app/api/creator/polls/[pollId]/route.ts` (snapshot), `.../vote/route.ts`, `app/api/creator/overlay/[token]/route.ts`.
- Pages: `app/viewers/page.tsx`, `viewer-client.tsx`, `app/overlay/[token]/page.tsx`, `overlay-client.tsx`.
- `next.config.ts`: added `headers()` (no-store, no-referrer) for `/viewers`, `/viewers/:path*`, `/overlay/:path*`. This is outside the brief's file list; the pages need the headers because only route handlers set them otherwise.
- Tests: `links.test.ts`, `viewer-routes.test.ts`, `poll-routes.test.ts`, `overlay.test.ts`. Widened the slug test in `settings.test.ts` to scan `src/app`.
- `supabase/tests/creator_poll_services.sql`: added N4 (open, not-yet-due poll inserted directly; snapshot shows it open; xmin and xmax unchanged).
- `openspec/.../tasks.md`: 3.5, 3.6, 3.7 ticked.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npx vitest run src/lib/creator` | pass | 8 files, 139 tests passed |
| `npm test` (apps/web) | pass | 133 files, 1676 tests passed |
| `npm run typecheck` | pass | tsc --noEmit, exit 0 |
| `npx openspec validate creator-mode-and-viewer-polls` | pass | "Change ... is valid" |
| SQL in rolled-back transaction | pass | "creator_poll_services.sql: all checks passed"; creator_polls, creator_poll_votes, creator_viewer_links all 0 rows afterwards (the file has its own begin/rollback, so psql warned about nested transaction; harmless) |
| Widened slug test | pass | included in the full run |

## Failed or skipped
- Not run: `npm run build` (forbidden by the brief), live browser check of the pages.
- No automated test for the client components (2-second refresh, clear-on-denied, 1280x720 scaling, "vote received, refreshing" behaviour); the routes' contracts they depend on are tested. The 3.7 "denied-content clearing" and "lazy close" are therefore covered only at the route level (403 on denied; closed status passed through).

## Decisions made where the brief was open
- `revokeLink` does no plugin access check (same stance as `cancelPoll`), so a creator who lost approval can still switch links off. The database still requires actor == creator.
- The public poll view has no poll id, so the vote route accepts `current` and resolves the open poll id server-side from the raw snapshot (status must be open). A real UUID in the path is used directly.
- Overlay tokens are hashed locally with plain SHA-256 (`hashForKind` in `links.ts`) because `hashLinkToken` in `audience.ts` needs the 32+ character secret and the overlay must work without it. Viewer tokens need the secret; overlay does not. Observation for the Manager: `audience.ts` has one hash path that needs the secret; I did not edit it.
- Unknown database vote outcomes are mapped to `refused_poll` so raw outcomes never leave. Status map: success, repeat, unconfirmed 200; sign_in_required 401; conflict, closed 409; refused_poll 404; other 400.
- Query ids `s` and `c` only select which audience cookie to verify; the cookie is HMAC-bound to story, creator, viewer token hash and browser id, so they authorize nothing alone.
- Vote body limit 256 bytes, strict Zod `{optionId}` (1 to 64 chars).

## Notes for the Manager
- Sentry (`withSentryConfig`) is in use: token-bearing URLs (`/viewers/<token>`, `/overlay/<token>`, `/api/creator/overlay/<token>`) could be captured in breadcrumbs or transactions. Consider scrubbing those paths before launch.
- Creator panel (next part): copy and rotate both call `rotateLink(storyId, actorId, kind)` with kind `viewer` or `overlay`; it returns the raw token once and it can never be fetched again, so show it immediately. Join URL is `/viewers/<token>`, overlay URL is `/overlay/<token>`. Revoke calls `revokeLink(storyId, actorId, kind)`. Outcomes: `success`, `conflict`, `refused_actor`, `invalid_kind`, `invalid_hash`, `unavailable`, `refused_access` (with `reasons`). Rotate is rate limited by `creator_link_create` per actor.
- Defects in untouched files: none found.

## Questions for the owner
- None.

## Review
**Reviewer:** pending (must be a different agent than the author)

## Next
Review of this part, then the creator panel (copy, rotate, revoke) calling the link service.


## Round 2

**By:** Codex Builder (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-creator-polls-part4a-round2.md`

### Result
Done within the Builder scope: F1-F6, F8 and F9 implemented, F7 preserved as decided; all acceptance checks pass. Independent review and promotion remain with the Manager/owner. Tasks 3.5-3.7 were already checked in round 1; no task/spec edits in this round.

### What was done and root causes
| Finding | Root cause and implementation | Regression evidence |
| --- | --- | --- |
| F1 | Sentry had no token-path filter. New `src/lib/sentry-scrub.ts` recursively replaces token path segments in string fields, including request URL/Referer, transaction, exception text, breadcrumb URL/from/to/message, and span description/data/context attributes. Unrelated fields are preserved; unreadable payloads are dropped without throwing. All three `Sentry.init` files attach `sentryScrubHooks`; `instrumentation.ts` adds the same event processor before request-error capture. Hook signatures derive from the installed SDK's `init` options, checked against its options/event/breadcrumb/request/span declarations. | `sentry-scrub.test.ts`: 11 tests, including events, transactions, fetch/XHR/navigation/console breadcrumbs, unrelated fields, tokenless `/viewers`, malformed/cyclic/getter payloads, every runtime's wiring and request-error processor. Five mutations caught. |
| F2 | Overlay readers shared an address budget and the old 60/min budget gave two viewer tabs no headroom. `rate-limit.ts` now budgets `creator_public_read` at 120/min. Overlay GET uses a locally computed SHA-256 of the presented token before resolving it. Snapshot GET uses verified story:creator:browser identity. | `overlay.test.ts` asserts exact IP/hash/lookup order; `poll-routes.test.ts` asserts the scoped snapshot key; `rate-limit.test.ts` asserts the numeric budget. Three mutations caught. |
| F3 | `request.text()` buffered the entire vote body. New `readLimitedBody` in `public-http.ts`, called by vote POST, refuses declared lengths above 256 without opening the stream, then caps actual consumed bytes independently of the header and cancels over-limit reads. Strict JSON/Zod validation remains. | `poll-routes.test.ts`: oversized valid JSON with missing or false length, large declared length with an unread body, and a stream that must cancel after its first oversized chunk. Separate declared-length and actual-byte-cap mutations caught. |
| F4 | Comparing Origin against the internal request URL rejected public HTTPS origins behind a TLS-terminating proxy. Pure `isSameOrigin` in `public-http.ts` compares parsed Origin host including port to the first forwarded host, falling back to Host only when that header is absent. Missing/null/malformed origins fail closed. Vote POST calls it. | Eleven table cases cover same/different host, scheme, port, missing/null/malformed values and forwarded host precedence. Route test accepts the public forwarded host over internal HTTP. Reverting the proxy fix or removing the origin check fails tests. |
| F5 | Cookie verification could read the database before address throttles. New fail-open `creator_public_ip` policy is 1200/min. Snapshot runs it before session verification, then verified-identity read throttling. Vote runs it and `viewer_vote_ip` before session verification, then `viewer_vote` after verification. Overlay runs it before token-hash read throttling and lookup. Join is unchanged. | `poll-routes.test.ts` counts cookie database reads and asserts zero when either pre-limit rejects; invalid sessions never reach the read-identity budget. Overlay asserts limiter/lookup order. Three ordering mutations plus a policy-budget mutation caught. |
| F6 | Join behavior was correct but lacked regression checks. Only `viewer-routes.test.ts` changed: pre-lookup limit order, invalid identity replacement, valid identity preservation, and both cookies' HttpOnly/Secure/SameSite=Lax/Path=/30-day Max-Age on localhost and a public host. | Four mutations caught: late limit, keeping an invalid id, replacing a valid id, and incorrect cookie attributes. The final join route has no implementation change. |
| F7 | No change, per decision: `viewer_vote` stays keyed by the browser-scoped digest, including sign-in mode; database ballot uniqueness remains authoritative. | Existing route/session tests remain passing. |
| F8 | `rotateLink` previously keyed creation only by actor. It now uses actor:story. No exported name, parameter or result shape changed. | `links.test.ts` asserts the exact actor/story key; reverting to actor alone fails. |
| F9 | Components previously had divergent terminal-state polling behavior. New pure `poll-refresh.ts` has no DOM or timers. Both clients call `nextPollRefresh`: 2 seconds for open, 10 seconds for closed/cancelled/no poll or denied, preserve the last result as closed when no public poll remains, clear on denial, retain current pace/content with unavailable on failure, and resume at 2 seconds when a new poll arrives. Components schedule the returned delay with recursive timeouts and ignore updates after unmount. Viewer choices/messages reset when option ids change; vote POST has no automatic retry. | `poll-refresh.test.ts`: 18 transition tests, including initial/open/closed/cancelled/empty/denied/failed, new-poll recovery and failure at both paces. Component timer/render behavior was not exercised in a browser. |

Changed application files, all beneath `apps/web/`:
- `instrumentation-client.ts`, `instrumentation.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`.
- `src/lib/sentry-scrub.ts` and `.test.ts`; `src/lib/rate-limit.ts` and `.test.ts`.
- `src/lib/creator/public-http.ts`, `links.ts`, `links.test.ts`, `poll-refresh.ts`, `poll-refresh.test.ts`, `poll-routes.test.ts`, `viewer-routes.test.ts`, `overlay.test.ts`.
- `src/app/api/creator/polls/[pollId]/route.ts`, `src/app/api/creator/polls/[pollId]/vote/route.ts`, `src/app/api/creator/overlay/[token]/route.ts`.
- `src/app/viewers/viewer-client.tsx`, `src/app/overlay/[token]/overlay-client.tsx`.

Administrative evidence: this note, the scoped claim row in `handoffs/STATUS.md`, the append-only history line, and `handoffs/logs/creator-4a-round2-*` (final command logs, mutation runner, individual mutation logs and summary). No excluded application files, migrations, database state, env files, dependencies or Next config were edited.

### Before/after mutation proof
The runner `handoffs/logs/creator-4a-round2-mutations.py` temporarily reverted one fix at a time, invoked the installed local Vitest with `--configLoader native --pool threads`, restored original bytes in `finally`, and compared SHA-256 after each restoration. Each exit 1 below is an expected assertion failure with the fix removed, not a parser/import failure. Per-mutation full output is in `handoffs/logs/creator-4a-round2-mutant-<name>.log`.

```text
F1-scrub: exit=1; Test Files  1 failed (1) | Tests  9 failed | 2 passed (11); restored=True
F1-hook-instrumentation-client.ts: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F1-hook-sentry.server.config.ts: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F1-hook-sentry.edge.config.ts: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F1-request-error: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F2-overlay-key: exit=1; Test Files  1 failed (1) | Tests  1 failed | 5 passed (6); restored=True
F2-snapshot-key: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F2-policy: exit=1; Test Files  1 failed (1) | Tests  1 failed | 15 passed (16); restored=True
F3-content-length: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F3-stream-cap: exit=1; Test Files  1 failed (1) | Tests  2 failed | 36 skipped (38); restored=True
F4-proxy: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F4-origin-removed: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F5-snapshot-IP: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F5-vote-public-IP: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F5-vote-IP: exit=1; Test Files  1 failed (1) | Tests  1 failed | 37 skipped (38); restored=True
F5-IP-policy: exit=1; Test Files  1 failed (1) | Tests  1 failed | 15 passed (16); restored=True
F6-join-order: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F6-invalid-cookie: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F6-valid-cookie: exit=1; Test Files  1 failed (1) | Tests  1 failed | 10 skipped (11); restored=True
F6-cookie-attributes: exit=1; Test Files  1 failed (1) | Tests  2 failed | 9 skipped (11); restored=True
F8-link-key: exit=1; Test Files  1 failed (1) | Tests  1 failed | 11 skipped (12); restored=True
```

After restoring fixes: all 11 focused files / 209 tests pass, covering every test above (snapshot/vote 38, join 11, overlay 6, links 12, rate policy 16, scrubber 11, refresh 18, plus unchanged creator tests). All 21 mutants were caught and all 21 originals matched their pre-mutation hashes. No mutation touched another builder's files.

### Checks (real final output)
| Check | Result | Output/evidence |
| --- | --- | --- |
| Focused: `npx vitest run src/lib/creator src/lib/rate-limit.test.ts src/lib/sentry-scrub.test.ts --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files 11 passed (11)`; `Tests 209 passed (209)`; `handoffs/logs/creator-4a-round2-focused.log` |
| Full: `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files 138 passed (138)`; `Tests 1770 passed (1770)`; `handoffs/logs/creator-4a-round2-suite.log` |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit`; no diagnostics; `handoffs/logs/creator-4a-round2-typecheck.log` |
| `npx --no-install openspec validate creator-mode-and-viewer-polls` from root | pass, exit 0 | `Change 'creator-mode-and-viewer-polls' is valid`; `handoffs/logs/creator-4a-round2-openspec.log` |
| Required per-finding fail-without-fix tests | pass | All 21 expected assertion failures above, restored and followed by passing tests. |

### Failed or skipped
- The initial full run failed: `Test Files 2 failed | 136 passed (138)` and `Tests 14 failed | 1753 passed (1767)`. Twelve failures were in concurrent `src/lib/engine/universes.test.ts` (`MissingCanonUsageRecorderError: Canon compression requires a usage recorder.`); two were in concurrent `creator-actions.test.ts` (`Cannot read properties of undefined (reading 'join')`, `issues.join is not a function`). Initial typecheck also found concurrent creator-action TS2554/TS2345/TS2379 diagnostics and, on an intermediate run, three universe-test TS2554 diagnostics. I did not edit those files. Their builders' subsequent changes were present for the final passing suite/typecheck. My own intermediate type errors were corrected before final validation.
- Two focused-command attempts were accidentally launched from the repository root, where Vitest is not installed. Both exited 1 with `npm error code ENOTCACHED` and `request to https://registry.npmjs.org/vitest failed: cache mode is 'only-if-cached' but no cached response is available.` No registry fetch succeeded; the actual acceptance run used the installed package in `apps/web`.
- Two preliminary mutation harness runs stopped on Python decoding/Windows newline handling (`UnicodeDecodeError`/`TypeError`, then `AssertionError: ('F5-snapshot-IP', 0)`). Original files were restored by `finally`; the harness was corrected and the complete 21-case run above passed.
- Skipped as prohibited: build, dev server, browser/deployed check, database commands, hosted/live writes, paid/model calls, branch creation and commits. No runtime Sentry send was attempted. Refresh policy transitions are unit tested; component rendering/timer integration and deployment behavior await independent review/owner checks.

### Questions for the owner
None. No new design decisions or gate clearance requested.

### Review
**Reviewer:** pending; must be a different model than this Builder. No self-review or approval claimed.

### Next
Manager dispatches independent review of Round 2 and its mutation evidence. Promotion remains an owner action.
