# Done note: creator polls docs and review follow-ups

**By:** Codex, Builder  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-creator-polls-docs.md`

## Result
Done locally; independent review and the design discrepancy below remain for the Manager.

## What was done
- Added `docs/docs/architecture/creator-mode-and-viewer-polls.md` and sidebar entry; documented access, persistence, identity, lifecycle, confirmation, public routes, rate limits, operations and deferrals. Linked it from `multiplayer.md`; updated `rate-limiting.md`. Marked task 4.1 complete in `openspec/changes/creator-mode-and-viewer-polls/tasks.md`.
- N3: `apps/web/src/lib/creator/public-http.ts` normalizes host case and default ports using URL parsing; added regression cases to `poll-routes.test.ts`. Root cause: comparison used the raw Host header against the normalized URL host.
- N5: `apps/web/src/lib/sentry-scrub.ts` exports `withSentryScrubbing`, which applies hooks after supplied options; all three Sentry initialization files use it, and `sentry-scrub.test.ts` tests an overriding supplied hook. Root cause: spread hooks could be overridden by later initialization options, while the prior test only looked for the spread text.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Regression tests before fixes | pass (failures reproduced) | Focused run: 2 files failed, 5 tests failed and 49 passed. Three host cases expected true but got false; helper test: `TypeError: withSentryScrubbing is not a function`; wiring test also failed. |
| Focused tests after fixes | pass | 2 test files, 54 tests passed. |
| Full suite | pass | `npm test -- --configLoader native --pool threads`: 142 files and 1840 tests passed. The only later test edit corrected a TypeScript annotation; focused tests reran successfully. |
| Typecheck | pass | `npm run typecheck`: `tsc --noEmit`, exit 0 after correcting the test event type. Initial run failed with TS2379 in the new test. |
| Docs build | pass | `npm run build`: `[SUCCESS] Generated static files in "build"`, exit 0. Docusaurus also printed `@docusaurus/core update check failed` because the local update config store was inaccessible. |
| Links and braces | pass | Checked the two newly written root-relative links against existing pages; inspected the new page for braces outside inline code, none found. Docusaurus build also checked internal links. |

## Failed or skipped
The first typecheck failed on the new test's incomplete event type; corrected and rerun successfully. No web production build, database commands, registry access, browser walkthrough, or independent review was run, as outside this handoff. Docusaurus's optional local update check failed as shown above; the build itself passed.

## Questions for the owner
- The earlier design section 7 specifies `creator_poll_start` keyed by creator and story, while `apps/web/src/lib/creator/polls.ts:227` passes only the creator ID. No Manager amendment explicitly changes that key. The documentation reports the current implementation; should the implementation or design be changed? No code change was made for this discrepancy.

## Review
**Reviewer:** pending, a different agent than the author.

## Next
Manager: arrange independent review, resolve the rate-limit scope discrepancy, and continue acceptance task 4.2.

## Round 2

Manager decided the design is correct: `creator_poll_start` now uses `actorId:storyId`, matching the link service; the two rate-limit tables say creator and story. Root cause: the poll-opening call previously supplied only the actor ID despite the design specifying creator plus story. The earlier question is resolved.

Before the fix, the adjusted exact-key test failed: expected `actor-1:story-1`, received `actor-1` (1 failed, 33 passed). After the fix: creator tests 9 files / 186 tests passed; full suite 142 files / 1847 tests passed; `npm run typecheck` exited 0; docs build exited 0 with `[SUCCESS] Generated static files in "build"`. Docusaurus again reported its optional local update check failed due to inaccessible config store. Independent review remains pending.

## Round 3

- Finding 1: `withSentryScrubbing` now calls each supplied hook once with the original payload and hint, preserves a null drop, and scrubs its returned payload. Event and transaction hooks support the SDK's synchronous or PromiseLike return; breadcrumb remains synchronous. With no supplied hook the existing synchronous scrubbers are used. A thrown hook error propagates rather than returning an unscrubbed payload. SDK types checked at `apps/web/node_modules/@sentry/core/build/types/types/options.d.ts:597`, `:622`, `:634`.
- Tests: for each of `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb`, added tests named `preserves a supplied drop`, `scrubs a supplied transformation and preserves harmless changes`, and `scrubs when no hook is supplied`. They exercise the helper output, original arguments, null, added token URL and retained data; the first two hooks use async supplied functions. Before the fix, the focused run failed as intended: 1 file failed, 6 failed / 14 passed; all three drop tests received a payload instead of null and all three transformation tests reported zero supplied-hook calls. After the fix the focused run passed 1 file / 20 tests.
- Finding 2: qualified HTTP 429 and Retry-After to public routes and described the creator controls' server-action error message; checked `src/lib/creator/public-http.ts` and `src/app/stories/[storyId]/creator-actions.ts`, `creator-messages.ts`. The other rate-limit page made no blanket 429 claim, so needed no change.
- Finding 3: documented secret-dependent creation/rotation of both links, viewer exchange/session/vote, existing overlay operation, and secret-independent poll administration, confirmation and link revocation. Checked `src/lib/creator/audience.ts`, `links.ts`, `polls.ts`, `viewer-session.ts` and the public routes.
- Clarifications: cookie lifetime and no token age expiry (`audience.ts`, `links.ts`); editable trimmed confirmation and blank UI fallback (`polls.ts`, `creator-actions.ts`); retained refresh pacing (`poll-refresh.ts`); four-key shape, 401 sign-in flow and poll envelopes (`public-view.ts`, vote and snapshot/overlay routes, `viewer-client.tsx`); settlement reads (`supabase/migrations/20261123000018_creator_poll_services.sql`, migration 019 and `polls.ts`). Removed the vague deferred-controls sentence; Twitch and countdown remain named.

Checks: full `npm test -- --configLoader native --pool threads` passed 142 files / 1858 tests; `npm run typecheck` passed with `tsc --noEmit`; `docs` build exited 0 with `[SUCCESS] Generated static files in "build"`. The optional Docusaurus update check again failed to access the local config store. Initial typechecks failed in the new test fixtures (TS2322/TS2339, then TS2305 for a non-exported type); fixed with SDK-compatible types and reran successfully. The final change after the full suite was type-only; the focused suite and typecheck passed afterward. No database commands, web build, dev server or independent re-review were run.
