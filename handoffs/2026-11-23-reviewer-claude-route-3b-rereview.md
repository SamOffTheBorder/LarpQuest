# Handoff: re-review choosing the Claude subscription at story creation, after round 3

**From:** Manager  **To:** Reviewer (the same Codex session that wrote the creation review)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half), re-review 1

## Goal
Your review returned two findings: the model choice made in a guided start was lost when the person continued to the story form after the world was published, and the "try with local models" recovery failed for a premise draft made with the subscription preset. The builder's round 3 claims both are fixed. Check each against the code, and check that the story form behaves exactly as before when it is opened the ordinary way. Read only: you append one section to your review note.

## Read first
- `handoffs/2026-11-23-builder-claude-route-3b-round3.md` (the Manager's decisions: these are the standard) and the `## Round 3` section of `handoffs/2026-11-23-done-claude-route-3b-creation.md`
- `apps/web/src/app/universes/[draftId]/review/publish-button.tsx` and its test; `apps/web/src/app/stories/new/page.tsx`, `page.test.ts`, `intent-form.tsx`, `premise-model-grid.tsx`; `apps/web/src/lib/research/drafts.ts` (`getDraft` and its access rule); `apps/web/src/lib/engine/premise-drafts.ts` (lines 200 to 250); `apps/web/src/app/stories/new/[draftId]/actions.ts` and `actions.test.ts`

## Questions to answer
1. Findings 1 and 2: fixed as decided, partly, or not. File and line.
2. **The draft id in the link.** Where is it validated; which function loads the draft and how does it enforce the owner (state the query or policy); what does the page do for an id that is malformed, not found, another user's, or a draft that was never published? Can the query value make the page show or submit anything from a draft the signed-in user does not own, or reveal that such a draft exists (a different response or timing a person could notice)?
3. **Hidden fields while the section is closed.** With a draft id: exactly which fields are submitted closed and open, and are they the same values (no double submission of one field with two values when the section is opened)? With no draft id: byte for byte the same form output as before this round, closed and open (compare with the diff; name the test that pins it)?
4. **The three presets.** A draft stored `'local'`, `'hosted'` and `'claude'` (recommended mix, and one model with one effort) each start the form correctly; a stored subscription choice with a model no longer in the list or a malformed value is ignored or refused, not passed through.
5. **Server side unchanged.** The premise and blank-story actions still validate everything they receive; nothing is trusted because it came from a hidden field.
6. **Recovery switches.** Both switches clear the subscription choice and nothing else; the retried generation uses the replacement preset; a draft that never had a subscription choice is saved exactly as before.
7. **Tests.** For each fix name the test that fails if it were removed; say what `page.test.ts` really renders and what it mocks. Run the changed test files, the full suite and typecheck. The bridge test file is being changed by another builder right now: report its failures, do not judge them.
8. With rounds 1 to 3 together, is anything left that stops the creation half of task 2.4 from being accepted?

## Scope
- **Do:** read; read-only git; from `apps/web`: the changed test files and the full suite with `npm test -- --configLoader native --pool threads`, `npm run typecheck`. Append `## Re-review 1` to `handoffs/2026-11-23-done-claude-route-3b-creation-review.md`.
- **Do not:** edit any other file; run database commands, builds, model or network calls, git commands that change anything.

## Return format
The `## Re-review 1` section: the earlier findings with their state; new findings ranked, with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
