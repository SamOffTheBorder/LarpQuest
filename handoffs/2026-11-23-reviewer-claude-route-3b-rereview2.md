# Handoff: second re-review of story creation on the Claude subscription, after round 4

**From:** Manager  **To:** Reviewer (the same Codex session as the first two reviews)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.4 (creation half), re-review 2

## Goal
Your re-review found that the ordinary story form no longer reset a model choice when "More options" was closed and reopened, against the round 3 standard. The Manager changed the standard instead of the code's direction: a choice the person made is never silently dropped. Round 4 implements that. Check it. Read only: you append one section to your review note.

## The standard now (from `handoffs/2026-11-23-builder-claude-route-3b-round4.md`)
1. A choice survives closing and reopening the section, with or without a research draft.
2. On the ordinary form, once the person has changed the base preset or the subscription model or effort, a closed section submits the current base preset and subscription choice as hidden fields.
3. A form never opened or changed, with no research draft, submits no preset fields: exactly as before tonight.
4. Per-role and per-tier overrides are dropped when the section closes (unchanged, reported by the builder, not part of this round).

## Read first
- The `## Round 4` section of `handoffs/2026-11-23-done-claude-route-3b-creation.md`
- `apps/web/src/app/stories/new/intent-form.tsx`, `intent-form.test.ts`, `premise-model-grid.tsx`, `page.test.ts`

## Questions to answer
1. Points 1 to 3 of the standard: met or not, file and line. What exactly counts as "changed" in the code, and is there any path where the person changed the choice and a closed section still submits nothing, or where an untouched form submits something?
2. The builder also changed what the guided action receives while the section is open (`intent-form.tsx` near line 330): what changed, is it correct, and can it send two values for one field?
3. Closed versus open: the same field never submitted twice with different values; the hidden fields carry only values from the role exports; the server still validates everything.
4. What `intent-form.test.ts` really does (it simulates React hooks): which of the behaviours above does it truly exercise, and which rest on reading?
5. Run the changed test files, the full suite and typecheck.
6. With rounds 1 to 4 together, is anything left that stops the creation half of task 2.4 from being accepted?

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/app/stories/new`, the full suite the same way, `npm run typecheck`. Append `## Re-review 2` to `handoffs/2026-11-23-done-claude-route-3b-creation-review.md`.
- **Do not:** edit any other file; run database commands, builds, model or network calls, git commands that change anything. Other builders are editing files under `apps/web/src/lib/import/` and `apps/web/scripts/` now: failures there are reported, not judged.

## Return format
The `## Re-review 2` section: findings ranked, with file and line and a root cause, each marked fix-now, fix-later or owner-decision; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
