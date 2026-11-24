# Handoff: creator mode docs, round 3: fixes from review 1

**From:** Manager  **To:** Builder (Codex, the author of rounds 1 and 2)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `creator-mode-and-viewer-polls` task 4.1 and follow-up N5, round 3

## Goal
Close the three findings of `handoffs/2026-11-22-done-creator-polls-docs-review.md` (verdict CHANGES NEEDED) and add the small clarifications the reviewer listed. Read that note first; it has file and line references and a root cause per finding.

## Manager decisions (binding)
1. **Finding 1, `withSentryScrubbing` composes, it does not replace.** Root cause on the Manager's side: the round 1 brief said the scrubber hooks must be the final ones and did not say supplied hooks must still run. For each of `beforeSend`, `beforeSendTransaction` and `beforeBreadcrumb`: when the supplied options carry a hook, call it first with the original arguments (event or breadcrumb, and the hint); if it returns `null`, the result is `null` and the scrubber is not needed; otherwise pass what it returned to the scrubber and return the scrubber's result. Where the installed Sentry types allow the supplied hook to return a promise (check the SDK's own type definitions under `apps/web/node_modules/@sentry`, do not guess), await it and keep the return type valid for `Sentry.init`. When no hook is supplied the behaviour is exactly today's. A supplied hook that throws must not cause an unscrubbed payload to be sent: let the error propagate or drop the payload, whichever the SDK treats as not sending, and say which in the done note. The scrubber still cannot be removed or reordered by anything in the supplied options.
2. **Tests for decision 1**, on the helper's real output, for each of the three hooks: the supplied hook is called once with the original payload; a supplied hook returning `null` drops; a supplied hook that adds a token-bearing URL to the payload still ends up scrubbed; a supplied hook's harmless change survives; no supplied hook behaves as before. Show once that the drop test fails against the current replacing implementation (it is the current state: run the new test before the fix), then fix.
3. **Finding 2.** In `docs/docs/architecture/creator-mode-and-viewer-polls.md`, the statement about HTTP 429 applies to the public routes only. Say what the two creator-control policies do instead (the server action returns an error message to the panel; no HTTP status or retry header is involved). Make `rate-limiting.md` say the same if it repeats the claim.
4. **Finding 3.** Without `CREATOR_SESSION_SECRET`: creating or replacing a link of either kind fails, the viewer join, viewer session and voting fail; an overlay link that already exists keeps working; poll administration, confirmation and switching a link off do not need the secret. State all of it explicitly.
5. **Clarifications to add (short, each traceable to the code the reviewer cites):** the signed cookie's own 30-day lifetime and that link tokens do not expire by age; at confirmation the creator may edit the action text (1 to 200 characters after trimming) and an empty text field uses the chosen option; after a failed refresh the pages keep their previous pacing; the public four-key shape does not say whether sign-in is required, an anonymous vote on a sign-in poll gets 401 with `sign_in_required` and the viewer page then offers sign-in; snapshot and overlay responses are envelopes with a `poll` member; "when observed" means a read that reaches the settlement step. In "Deferred", name the concrete items or drop the vague sentence.
6. Nothing else changes: no edit to `public-http.ts`, `polls.ts`, the routes, the screens, migrations, specs or design.

## Scope
- **Do:** `apps/web/src/lib/sentry-scrub.ts` and `sentry-scrub.test.ts`; the three Sentry initialisation files only if the helper's signature forces it; the two docs pages named above; the done note.
- **Do not touch:** everything else, in particular `apps/web/src/lib/ai/roles.ts`, the model pickers and `docs/docs/reference/model-roles.md` (another builder is editing them now), dice files, `stories.ts`, `settings-actions.ts` (a reviewer runs short mutation checks there: a failure only in their tests that disappears on a rerun is theirs), `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`; from `docs`, `npm run build`. No database commands, no registry access, no web app build, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] Decision 2 tests present; the before-the-fix failure shown once.
- [ ] Each doc correction made, with the code location it was checked against listed in the done note.
- [ ] Full suite, typecheck and docs build pass (paste totals).

## Return format
Append a "Round 3" section to `handoffs/2026-11-22-done-creator-polls-docs.md`: per finding what changed, the test names, before and after results, real check output, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
