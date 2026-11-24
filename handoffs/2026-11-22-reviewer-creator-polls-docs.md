# Handoff: review the creator mode docs and three small code follow-ups

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` task 4.1 plus follow-ups, review 1

## Goal
Two things. First, decide whether the new architecture page tells the truth about what was built: a reader will operate and extend this feature from it. Second, review three small code changes made in the same job.

## Read first
- `handoffs/2026-11-22-builder-creator-polls-docs.md` (the brief) and `handoffs/2026-11-22-done-creator-polls-docs.md` (both rounds)
- The docs: `docs/docs/architecture/creator-mode-and-viewer-polls.md` (new), the changed parts of `docs/docs/architecture/multiplayer.md` and `rate-limiting.md`, the sidebar entry
- The source of truth for every statement: `openspec/changes/creator-mode-and-viewer-polls/design.md` including its three Manager amendment sections (parts 1, 3 and 4), migrations `supabase/migrations/20261123000014` to `…019`, `apps/web/src/lib/creator/` (all files), `apps/web/src/lib/rate-limit.ts`, `apps/web/src/lib/sentry-scrub.ts`, the routes under `apps/web/src/app/viewers`, `app/overlay`, `app/api/creator`, the creator screens under `app/settings/creator` and `app/stories/[storyId]/creator-*`, and the confirmation wrapper in `apps/web/src/lib/engine/turns.ts`
- The code follow-ups: `apps/web/src/lib/creator/public-http.ts` (`isSameOrigin`), `apps/web/src/lib/sentry-scrub.ts` (`withSentryScrubbing`) and the three Sentry initialisation files (`apps/web/instrumentation-client.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`), `apps/web/src/lib/creator/polls.ts` line 227 (rate-limit key), and their tests
- `handoffs/2026-11-22-done-creator-polls-part4a-public-routes-review.md`, Re-review 1, findings N3 and N5 (what the first two follow-ups answer)

## Questions to answer
1. **Accuracy.** Go through the new page statement by statement. List every statement that is wrong, outdated against an amendment, or cannot be traced to the code, with the doc line and the code location. Check every number: rate limits and windows, refresh intervals, token and cookie lifetimes, text and option limits, duration bounds, the minimum secret length. Check the public shape, the route list and what each route returns, the lifecycle rules (what cancels a poll on the next read versus what only hides and freezes it), the sign-in mode description, and the statement of what one vote per browser does and does not prevent.
2. **Completeness.** Is anything a maintainer or operator needs missing: what breaks without `CREATOR_SESSION_SECRET` and what still works, the known limits recorded in the design's part 4 amendment item 8, the fact that poll text reaches the audience unscreened, that viewer input never reaches a model, that nothing here is Twitch? Is anything described as built that is deferred, or the reverse?
3. **Docs mechanics.** Links root-relative without `/docs`, no brace outside a code span, sidebar entry correct, and the two edited pages consistent with the new one (the rate-limiting page lists the same seven policies with the same numbers and keys).
4. **N3.** `isSameOrigin`: does it now accept a mixed-case host and an explicit default port on either side, and still refuse everything it refused before (different host, non-default port mismatch, missing, `null` or unparsable origin, forwarded host present and different)? Does the scheme used for parsing the header side matter for the default-port rule, and can that be abused to make two different origins compare equal?
5. **N5.** `withSentryScrubbing`: are the scrubber hooks guaranteed to run last even when the supplied options carry their own `beforeSend`, `beforeSendTransaction` or `beforeBreadcrumb`, and do supplied hooks still run (before the scrubber) and keep the ability to drop an event? Do all three initialisation files use it, and does the test exercise the helper's real output and not source text?
6. **Rate-limit key.** `creator_poll_start` keyed by actor and story: consistent with the design and the link service; test asserts the exact key; no other change in `polls.ts`.
7. Is task 4.1 accurately ticked?

## Scope
- **Do:** read; from `apps/web` run `npm test -- --configLoader native --pool threads` and `npm run typecheck`; from `docs` run `npm run build` if it works in your sandbox, otherwise say so. Write only the review note under `handoffs/`.
- **Do not:** edit any source, doc, spec or test; run database commands, the web app build, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`. A dice job is still writing `apps/web/src/lib/engine/dice.ts`, `stories.ts` and `settings-actions.ts`: a failure located only there is not part of this review.

## Return format
Write `handoffs/2026-11-22-done-creator-polls-docs-review.md`: ranked findings with file and line, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
