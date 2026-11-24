# Done note: creator polls docs review

**By:** Codex, Reviewer  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-creator-polls-docs.md`

## Result

Done: independent review completed; CHANGES NEEDED for hook composition and two documentation corrections.

## What was done

- Reviewed the Builder brief and both done-note rounds, the prior public-routes re-review (N3/N5), the design and all three amendments, migrations 014–019, creator services and public routes, creator screen behavior, confirmation wrapper, changed docs and sidebar.
- Checked every paragraph and numeric claim in the new page against the current implementation. Findings and traceability are below.
- Ran the three required checks and additional read-only runtime probes. No source, docs, specs or tests edited; no database, live-place, network or model calls. Review claim and return recorded here; only this handoff note was written intentionally.

## Review

**Reviewer:** Codex, separate dispatched review session. The Manager's handoff identifies the review lane as GPT-6.1-sol and the Builder author as GPT-6.1-terra; runtime model identity was not independently inspected.

### Ranked findings

1. **P2 / fix-now — Supplied Sentry hooks never run, including hooks that drop events.** `apps/web/src/lib/sentry-scrub.ts:36–37`; test `apps/web/src/lib/sentry-scrub.test.ts:54–56`. Spreading `sentryScrubHooks` over the input guarantees scrubbing but discards all three supplied hooks. This fails question 5's explicit composition/drop requirement. A supplied `beforeSend: () => null` now sends a scrubbed event instead of dropping it; the same is true of transactions and breadcrumbs. Root cause: replacement is used where composition is required. Run the supplied hook first (including supported async event/transaction results), preserve `null`, then scrub its returned payload. Test actual output for all three hooks, transformed payloads and drops. The present test exercises actual helper output, but deliberately asserts replacement and never asserts invocation or drop preservation. All three initialization files correctly call the helper, and current configurations supply no extra hooks, so this is a helper-contract defect rather than evidence of a current token leak.

2. **P3 / fix-now — The blanket HTTP 429 claim is false for creator controls.** `docs/docs/architecture/creator-mode-and-viewer-polls.md:40`. The following table includes `creator_poll_start` and `creator_link_create`, but their callers catch `RateLimitExceededError` and return a server-action error result/message, without setting HTTP 429 or Retry-After: `apps/web/src/app/stories/[storyId]/creator-actions.ts:120–121`, `190–196`, `218–219`, and `creator-messages.ts:58–60`. Only public route handlers map the exception to `publicRateLimited` (`apps/web/src/lib/creator/public-http.ts:39–46`). Root cause: public HTTP error mapping was generalized to all seven policies. Qualify the sentence to public route responses and describe creator controls' error result.

3. **P3 / fix-now — Missing-secret operations omit overlay creation/rotation.** `docs/docs/architecture/creator-mode-and-viewer-polls.md:54`. It names viewer link creation, sessions and voting, then says existing overlays work, but leaves an operator without the important distinction that **creating or rotating either kind of link also fails**. `rotateLink` calls `issueLinkToken` regardless of kind (`apps/web/src/lib/creator/links.ts:80–85`); that helper requires the secret (`audience.ts:64–65`). Existing overlay resolution alone bypasses that prerequisite (`links.ts:141–145`). State both kinds explicitly. Poll administration/confirmation and link revocation do not themselves require this secret; viewer exchange/session verification/voting do. Root cause: the overlay read exception was documented without the shared token-issuance dependency.

### Answers and traceability

| Area / new-page lines | Assessment and source evidence |
| --- | --- |
| Purpose, 3 | Accurate: advisory action, no viewer free text or new model call, no Twitch. Vote body is strict option-ID-only; confirmation supplies the ordinary proposal. |
| Access, 7 | Accurate against `settings.ts`, `registry.ts`, account settings actions and creator visibility/actions. Existing profile required; account switch plus owner/GM/player visibility; spectators cannot operate the panel. Dependencies and malformed-settings refusal match. Owner/GM self-approval and the validated character selector are built. |
| Persistence, 11 | Three tables and added columns match migration 014. RLS helper permits own player rows or owner/GM; votes have no client policy. Migration 017:115–118 removes authenticated token-hash reads. Service functions/grants match migrations 016–019. |
| Identity, 15–17 | Tokens are 32 random bytes; both cookie attributes use `audienceCookieOptions`; the signed binding includes expiry and current token hash. Anonymous voter digest excludes the link token; sign-in digest uses a validated account ID. Casual-repeat limitations are accurate (`audience.ts`, `viewer-session.ts`, `links.ts`). Both cookies have a 30-day maximum age, and the signed cookie itself expires after 30 days. Tokens have no automatic age-based expiry; rotation/revocation invalidates them. The page gives the browser lifetime but could explicitly give the signed-cookie lifetime too. |
| Bounds, 21 | All match: title/option 1–200; 2–5 options; 15–1800 seconds; default 60. `polls.ts:27–32`, validation functions and `registry.ts` defaults; SQL guards agree. TypeScript also rejects option-text duplicates case-insensitively. |
| Lifecycle, 23 | Accurate against `creator_settle_poll` (018:83–111), `creator_poll_needs_change`, snapshot/open/vote functions (019), plus access checks in TypeScript. Account/membership/control/turn loss is settled as cancellation; plugin loss blocks serving/voting without cancellation. Locked turns preserve ongoing ballots; opening/confirmation are refused. “When observed” means a read that reaches settlement: a public denial can return before that SQL runs. No scheduler closes hidden polls autonomously. Unique positive maximum, tie/zero, lazy deadline closure and first-vote semantics match. |
| Confirmation, 27 | Accurate against final `confirm_creator_poll` (017:57–112), immutable trigger, `confirmPoll` and engine wrapper. Submission and poll pointer are atomic; same payload retries are idempotent; changes conflict; ordinary moderation/proposals remain. Reopening preserves accepted actions. Useful completeness addition: before acceptance the creator can edit the action text (trimmed 1–200 characters); blank UI text uses the selected option. This is implemented in `polls.ts`'s `confirmPoll` and `creator-actions.ts:269–272`, rather than deferred. |
| Public routes, 31–36 | All seven listed GET/POST surfaces exist. Join redirects with 303 and `s`/`c`; snapshot and overlay JSON are envelopes containing `poll`, not bare DTOs. The DTO has exactly the stated four keys and exact nested keys (`public-view.ts`); only open/closed states are exposed, with drafts/cancelled filtered to null. `current` snapshot selects latest open, otherwise latest closed (019:214–239); voting requires a currently open poll. Vote success/refusal outcome envelopes match; malformed/auth/server failures instead use error responses. Unknown/revoked/rotated viewer links share 404. Same-origin, no-store/no-referrer, 1280×720 and 2/10-second pacing match. Transient failures preserve prior pacing (`poll-refresh.ts:15`), a qualification worth adding to “otherwise.” |
| Rate tables, 40–50 | All seven numbers/windows/keys match `rate-limit.ts:62–69`, route call sites, `polls.ts:227` and `links.ts:87`. The two documentation tables agree. All seven policies set `failClosed: false`. Only the universal 429 statement needs correction (finding 2). |
| Operations, 54–56 | Minimum secret length is 32 characters. Sentry scrubber covers events/transactions/breadcrumbs on all runtimes. Known limits from part-4 amendment item 8 are all present: first XFF trust, no counter pruning, database work per refresh. Unscreened audience text, rating responsibility and casual-repeat limitations are present. Add the missing-secret distinction in finding 3. |
| Deferrals, 60 | Twitch Phase C and public countdown are not implemented. No deferred Twitch integration is described as built. “Additional controls described as later” is vague; naming any intended control would make this more useful. |

The completeness additions above are nonblocking clarifications; findings 1–3 are the requested corrections. Sign-in mode is described correctly, but the route contract would be clearer if it stated that the four-key snapshot does not advertise sign-in: an anonymous vote gets HTTP 401 / `sign_in_required`, and the viewer then offers sign-in (`vote/route.ts:49`, `viewer-client.tsx`). No new owner decision is required for any of these corrections.

### N3: origin comparison

Pass. `public-http.ts:68–73` parses both sides using the Origin's protocol, normalizing mixed case and that protocol's default port. Using the same protocol matters: a hardcoded `http:` header parse would strip `:80` but fail to normalize HTTPS `:443` correctly. The current version keeps HTTP `:443` and HTTPS `:80` as non-default ports and refuses mismatches. It still refuses missing, null, unparsable or opaque origins, missing/empty target, different host, non-default mismatch, and a different first forwarded host even when Host matches. Additional probes passed 12/12; the existing table at `poll-routes.test.ts:393–412` also passes. Scheme-only differences are deliberately allowed by the Manager amendment; no additional cross-host or non-default-port collapse was found. No deployed-proxy check was run.

### N5: hook wiring

Partly: all three initialization files call `Sentry.init(withSentryScrubbing(...))`, and the helper's real output is tested rather than relying solely on source text. Scrubbers cannot be overridden by hooks inside the supplied object. Supplied-hook invocation, transformations and ability to drop are **not** preserved: finding 1. The separate runtime wiring check remains a source-text check; it supplements the behavioral helper test.

### Rate-limit key and task 4.1

`creator_poll_start` uses exactly `${actorId}:${storyId}`, consistent with design section 7 and `creator_link_create`. `polls.test.ts:154–159` asserts that exact key and the 60-second default. No unrelated defect was found in `polls.ts`. However, `git status --short -- apps/web/src/lib/creator/polls.ts` returns `?? apps/web/src/lib/creator/polls.ts`; `git diff -- ...` is empty because the file is untracked. There is no supplied pre-follow-up snapshot, so “no other change in polls.ts” cannot be independently proved by a historical diff. This is a verification limitation, not a claimed failure or inferred change.

Task 4.1's tick accurately records delivery of its three docs, sidebar and successful docs build, with all topics named in the task covered. It does not establish review acceptance; findings 2–3 remain before documentation approval. Tasks 4.2/4.3 remain unchecked. No checklist edits made.

## Checks

| Check | Result | Real output / evidence |
| --- | --- | --- |
| `npm test -- --configLoader native --pool threads` from `apps/web` | pass, exit 0 | `Test Files 142 passed (142)`; `Tests 1847 passed (1847)`; `Duration 5.24s` |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit` |
| `npm run build` from `docs` | pass, exit 0 | `[SUCCESS] Generated static files in "build".` Optional update check printed `@docusaurus/core update check failed` and inability to access the local update config store. |
| Manual links, braces and sidebar | pass | Existing targets for all six root-relative links across the three pages; zero `/docs` links and zero braces outside inline code. Sidebar line 25 adds the architecture doc beside multiplayer. Build also validates broken links. |
| Read-only origin probe | pass | `Additional origin cases: 12/12 passed` |
| Read-only Sentry composition probe | fail, defect reproduced | Output below; command itself exited 0 because it reports observations. |

The probes loaded the actual TypeScript modules by transpiling in memory with the installed TypeScript package. The Sentry module has type-only imports; unused public-http runtime imports were stubbed for the origin probe. No temporary source/test files or mutations were made.

```text
beforeSend: suppliedHookCalls=0, dropped=false, scrubbed=true
beforeSendTransaction: suppliedHookCalls=0, dropped=false, scrubbed=true
beforeBreadcrumb: suppliedHookCalls=0, dropped=false, scrubbed=true
Additional origin cases: 12/12 passed
```

For each hook the supplied function incremented a counter and returned null. Expected: one call and dropped=true. Observed: zero calls and dropped=false. This supplies behavioral evidence beyond the passing existing test suite.

## Failed or skipped

- Sentry composition/drop behavior fails as shown above. Required test, typecheck and docs build all pass; the optional Docusaurus update check fails as recorded.
- Database/RLS/lock-race commands, web production build, dev server/browser, deployed-proxy and live Sentry capture were not run, per handoff. No secret env files read.
- Historical proof that only the key changed in `polls.ts` is unavailable because it is untracked and no baseline was supplied.
- No graphify index exists (`Test-Path graphify-out/graph.json` returned `False`); graph construction was skipped to honor the handoff's review-only write scope. Direct source inspection used instead.
- One initial `rg` invocation passed a wildcard as a Windows path and failed with OS error 123. Repeated correctly with `-g '2026112300001[4-9]*'`; source inspection was not blocked.
- Shared-template log append and STATUS claim edits were skipped because the handoff explicitly allows writing only this review note. Claim/return evidence is contained here.

## Questions for the owner

None. Existing Manager decisions suffice; fixes can be dispatched without a new design decision.

## Next

Manager: hand off Sentry hook composition/drop preservation and the two doc corrections, then request an independent re-review. Keep promotion and wider acceptance tasks separate.

Verdict: CHANGES NEEDED.

## Re-review 1

**Reviewer:** Codex, separate Reviewer session from the Builder. **Date:** 2026-11-22. **Brief:** owner's re-review dispatch, binding decisions in `handoffs/2026-11-22-builder-creator-polls-docs-round3.md`, and Builder done note Round 3.

### Status per finding

| Finding | Status | Evidence |
| --- | --- | --- |
| 1: supplied Sentry hooks replaced | **Closed** | `apps/web/src/lib/sentry-scrub.ts:36–52` now composes all three hooks. Supplied hooks receive the original payload and hint once; null is preserved; returned payloads are scrubbed after harmless changes. Event/transaction wrappers await synchronous, Promise and PromiseLike results; breadcrumb stays synchronous. No-hook paths return the original scrubber functions. Independent runtime probe below verifies these behaviors, throws and rejected promises. |
| 2: blanket HTTP 429 claim | **Closed** | New-page line 40 limits HTTP 429/Retry-After to public routes and describes the two creator-control policies' panel error messages. Matches `public-http.ts:39–46`, `creator-actions.ts:120–121`, `190–196`, `218–219`, and `creator-messages.ts:58–60`. `rate-limiting.md` has no conflicting blanket HTTP claim and needs no further edit. |
| 3: secret dependency for overlay creation/rotation omitted | **Closed** | New-page line 54 explicitly lists link creation/replacement for both kinds, viewer join/session/voting, existing overlay operation, and secret-independent poll administration, confirmation and link switch-off. Matches `links.ts:80–85`, `107–125`, `141–145`, `audience.ts:40–43`, `64–65`, `viewer-session.ts:40–54` and the poll services. |

### Hook safety and SDK contract

Checked installed SDK types directly: `apps/web/node_modules/@sentry/core/build/types/types/options.d.ts:597`, `622`, `634` permit PromiseLike results for beforeSend and beforeSendTransaction, but only synchronous breadcrumb/null results. The helper conforms, and typecheck passes.

Throws propagate: an event or transaction hook's synchronous throw becomes a rejected promise because its wrapper is async. SDK `client.js:711–725` converts that rejection to an internal error; `_processEvent` rejects before `sendEvent` (`client.js:633–637`). It does not fall back to sending the original payload. For breadcrumbs, `breadcrumbs.js:16–21` calls the hook before adding the breadcrumb; a throw prevents insertion. No new fallback returns an unscrubbed payload. This SDK-path conclusion is from local code inspection, not a live Sentry capture.

The nine new per-hook tests exercise real helper output, including original arguments, drop, transformed token URL, harmless data and no supplied hook. The Builder reports the pre-fix focused run as 6 failed / 14 passed and the corrected focused run as 20 passed. I did not restore the old implementation because review mutations are prohibited; my first-review probe independently documented the old failure, and this run independently verifies the corrected behavior. The permanent tests do not explicitly cover throws or custom thenables; the independent probe does, with no defect observed.

### Six clarifications and deferrals

1. **Cookie/token lifetimes, line 15:** signed audience cookie expires after 30 days; raw links do not expire by age. Verified against `audience.ts:21`, `101`, `150–155`, `186` and token resolution in `links.ts` / migration 019. No age check is added to link resolution.
2. **Confirmation edits, line 27:** edited content is trimmed and bounded to 1–200 characters (`polls.ts:51–60`, `400–404`); blank UI text omits the override and uses the chosen option (`creator-actions.ts:269–272`). This accurately distinguishes pre-acceptance editing from immutable accepted submissions.
3. **Failed refresh pacing, line 36:** previous delay is retained (`poll-refresh.ts:15`); both clients use the shared transition function.
4. **Sign-in discovery, line 36:** the four-key DTO excludes sign-in mode (`public-view.ts`); anonymous strict-mode votes return 401 / sign_in_required (`vote/route.ts:45–49`, `polls.ts` voter digest path); viewer client offers sign-in (`viewer-client.tsx:85–87` and its sign-in UI).
5. **Response envelopes, line 36:** snapshot and overlay success responses have a poll member, matching their route handlers' `publicJson({ poll: buildPublicPoll(snapshot) })`. Error responses retain their separate error forms.
6. **Settlement observation, line 23:** cancellation is stated to occur on a read reaching settlement, with public denial potentially returning first. Matches creator access/session checks, `polls.ts` read path, `creator_settle_poll` in migration 018:83–111 and snapshot settlement in 019:214–239.

Deferred line 60 now names only Twitch Phase C and the public countdown; the vague additional-controls claim is removed. All six clarifications and the deferral correction match the Manager decisions. No new wrong statement or regression was found in the round-3 changes. The shared rate-limit numbers/keys, multiplayer link and sidebar remain consistent.

### New findings

None. No fix-now or owner-decision item remains from this review.

### Checks run (real output)

| Check | Result | Output |
| --- | --- | --- |
| `npm test -- --configLoader native --pool threads` from apps/web | pass, exit 0 | `Test Files 142 passed (142)`; `Tests 1858 passed (1858)`; `Duration 4.99s` |
| `npm run typecheck` from apps/web | pass, exit 0 | `> web@0.1.0 typecheck` / `> tsc --noEmit` |
| `npm run build` from docs | pass, exit 0 | `[SUCCESS] Generated static files in "build".` Optional `@docusaurus/core update check failed` warning about the inaccessible local config store remains. |
| Manual doc links/braces | pass | Three pages: six root-relative links, no missing targets, zero /docs links, zero braces outside inline code. |
| Independent composition probe, actual helper transpiled in memory | pass, exit 0 | Output below. No source mutations, temporary tests, network or Sentry transport used. |

```text
beforeSend: suppliedHookCalls=1, originalPayloadAndHint=true, dropped=true, transformationScrubbed=true, harmlessChangePreserved=true, noHookUnchanged=true, throwPropagates=true
beforeSendTransaction: suppliedHookCalls=1, originalPayloadAndHint=true, dropped=true, transformationScrubbed=true, harmlessChangePreserved=true, noHookUnchanged=true, throwPropagates=true
beforeBreadcrumb: suppliedHookCalls=1, originalPayloadAndHint=true, dropped=true, transformationScrubbed=true, harmlessChangePreserved=true, noHookUnchanged=true, throwPropagates=true
beforeSend: async transform/drop, PromiseLike transform, async rejection: 4/4 passed
beforeSendTransaction: async transform/drop, PromiseLike transform, async rejection: 4/4 passed
Composition probe: all assertions passed
```

The probe uses reference-identity assertions for original payload/hint, exact call counts, scrubbing of an injected token URL, preserved harmless data, and unchanged synchronous no-hook functions. It separately awaits transforms/drops, assimilates custom thenables and checks rejection propagation for the two async-capable hooks.

**Failed/skipped:** no required check failed. Docusaurus's optional update check still warns as recorded. No database commands, web app build, dev server, browser/deployed-proxy test, live Sentry capture, paid/model/network calls, env-file reads or source/test mutations. Existing no-baseline limitation for the untracked polls.ts remains; this re-review does not claim historical byte-for-byte verification of out-of-scope files. Only this review note was edited; no STATUS/log append outside the handoff's write scope.

**Task 4.1:** can be accepted. Its documented behavior, requested corrections, clarifications and docs-build check are satisfied. This acceptance recommendation does not complete tasks 4.2/4.3 or authorize promotion.

**Owner questions:** none. **Next:** Manager can close task 4.1 and continue the separately scoped acceptance work.

Verdict: APPROVE.
