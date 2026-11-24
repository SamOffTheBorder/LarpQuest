# Handoff: review the docs touch-up (usage recording, compact validator, parked video)

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to `model-tiers-and-pass-consolidation` task 6.1, review 1

## Goal
Three documentation pages were corrected to match the code. Decide whether every changed statement is true of the code as it is now, whether anything false or stale remains on those pages about the same subjects, and whether the pages promise more than the code does. Read only: you write one review note and change nothing else.

## Read first
- `handoffs/2026-11-22-builder-docs-touchup-usage-validator-video.md` and `handoffs/2026-11-22-done-docs-touchup-usage-validator-video.md` (it lists a code location for each corrected statement)
- The pages: `docs/docs/architecture/spend-caps.md`, `docs/docs/reference/model-roles.md`, `docs/docs/architecture/media-generation.md`; `docs/docs/architecture/turn-loop.md` was left unchanged by this job (it carries earlier accepted edits): check only that its validator call counts are still right
- The code the statements describe: `apps/web/src/lib/ai/gateway.ts`, `usage.ts`, `apps/web/src/lib/engine/baseline.ts`, `apps/web/src/app/stories/new/guided-actions.ts`, `apps/web/src/lib/ai/null-dependencies.test.ts`, `apps/web/src/lib/ai/roles.ts`, `validator-call.ts`, `apps/web/src/lib/engine/validator.ts`, `chapter-video.ts`, `apps/web/src/inngest/functions/generate-chapter-video.ts`, `apps/web/src/lib/ai/media-gateway.ts`
- Note: `gateway.ts` gained one further change after the docs job started (a cost given as a string is now accepted only as a plain decimal number): if a page describes cost sanitising, check it against the current code

## Questions to answer
1. For each changed passage (use `git diff` on the three pages; the diff also contains earlier accepted edits, so use the done note to tell which passages are this job's), open the cited code location and say: true, false, or true but misleading. Quote the sentence and the line for anything not plainly true.
2. Does any sentence remain on the three pages saying that an embedding or narration failure escapes without a usage row, that a fix is queued, or that there are two pass switches? Search, do not skim.
3. Are the remaining limits stated on the spend caps page and correct: a response without a cost records zero; the row write is best effort; a failed attempt's recording waits at most 2 seconds; no upper bound on reported values; usage read only from the top-level field?
4. Compact validator: does the page say it is off by default, changes the answer format and not the number of calls, that severity and suppression stay with the rule engine, that a standalone story without a schema gets no capability ids, and that nothing recommends turning it on? Anything stated as measured that is not?
5. Video: is "parked" described as the code behaves (what runs if a story has the flag on, what is retained but not offered, whether any production caller starts a job)? Verify the builder's claim that the retained request function has no production caller.
6. Docs rules: links root-relative without `/docs`; no brace outside a code span or fence; no custom heading ids. Run the docs build.

## Scope
- **Do:** read; read-only git; from `docs`: `npm run build` with `NO_UPDATE_NOTIFIER=1` (real exit code). Write only the review note.
- **Do not:** edit any page, source, test, spec or task file; run the web app's build or tests, database commands, model or network calls, git commands that change anything.

## Return format
Write `handoffs/2026-11-23-done-docs-touchup-usage-validator-video-review.md`: a table of checked statements (sentence, code location, verdict); ranked findings with page and line, each marked fix-now or owner-decision; the build's last lines; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
