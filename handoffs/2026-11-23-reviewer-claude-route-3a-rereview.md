# Handoff: re-review the Claude subscription choices in model settings after round 3

**From:** Manager  **To:** Reviewer (the same Codex session that wrote the settings review)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` tasks 2.4 (settings half) and 2.5, re-review 1

## Goal
Your review returned two findings to fix, one test gap and one docs sentence. The builder's round 3 claims all four are done. Check each against the code. Read only: you append one section to your review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-3a-round3.md` (the Manager's decisions: these are the standard) and the `## Round 3` section of `handoffs/2026-11-23-done-claude-route-3-screens-docs.md`
- `apps/web/src/app/stories/[storyId]/settings-actions.ts`, `settings-actions.test.ts`, `role-model-picker.tsx`, the new `role-model-value.ts` and its test, `docs/docs/architecture/local-deployment.md` line 73

## Questions to answer
1. Findings 1 to 3 and the docs sentence: fixed as decided, partly, or not. File and line.
2. **The moved composition.** Is the picker's behaviour the same as the version you reviewed for every row of your stored-value table (answer 1 of your review) and your restore cases (answer 2)? Does the picker use the helper everywhere, or is there still a second composition in an event handler? Did the earlier preview mismatch you noted (switching from custom back to a listed model) go away?
3. **Preset validation.** The order of checks; each refused input writes nothing; a valid recommended-mix request and a valid model-with-effort request still succeed; "Default" effort with a model still stores no `@effort`.
4. **Artist tier.** Kept exactly as stored for both forms of the preset; every other tier removed; an explicit illustrator still kept; a stored artist tier holding a subscription string (invalid) is not written back in a way that passes.
5. **Tests.** For each fix name the test that fails if it were removed. Run the changed test files, the full suite and typecheck.
6. With rounds 1 to 3 together, is there anything left that stops tasks 2.4 (settings half) and 2.5 from being accepted?

## Scope
- **Do:** read; read-only git; from `apps/web`: the changed test files and the full suite with `npm test -- --configLoader native --pool threads`, `npm run typecheck`. Append `## Re-review 1` to `handoffs/2026-11-23-done-claude-route-3a-settings-review.md`.
- **Do not:** edit any other file; run database commands, builds, the docs build, model or network calls, git commands that change anything.

## Return format
The `## Re-review 1` section: the earlier findings with their state; new findings ranked, with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
