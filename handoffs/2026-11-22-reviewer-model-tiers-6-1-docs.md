# Handoff: review the model tiers and call-count docs (task 6.1)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` task 6.1, review 1

## Goal
Decide whether a story owner reading these three pages gets a true picture of which model each role uses, what each switch does, and how many model calls a turn makes. A wrong call count or a wrong statement about spend caps is the worst kind of error here.

## Read first
- `handoffs/2026-11-22-builder-model-tiers-6-1-docs.md` (the brief) and `handoffs/2026-11-22-done-model-tiers-6-1-docs.md`
- The pages: `docs/docs/reference/model-roles.md`, `docs/docs/architecture/turn-loop.md` (the moderation paragraph and the new call-count table), `docs/docs/architecture/spend-caps.md`
- Sources of truth: `apps/web/src/lib/ai/roles.ts`, `performance-profiles.ts`, `gateway.ts`, `media-gateway.ts`, `spend.ts`, `budget.ts`, `usage.ts`, `validator-call.ts`; `apps/web/src/lib/engine/turns.ts`, `gatekeeper.ts`, `validator.ts`, `beat-check.ts`, `universes.ts`, `image-prompts.ts`, `chapter-illustration.ts`, the extraction and memory workers; `apps/web/src/lib/moderation/moderate.ts`; `openspec/changes/model-tiers-and-pass-consolidation/design.md` D1, D2, D3a, D8 and both Manager amendment sections

## Questions to answer
1. **Roles and tiers.** Every role listed with the tier the code gives it; none missing, none invented; resolution order (role, then tier, then the default for `defaults_version`) as `resolveModel` implements it; presets and defaults named correctly and nothing described as changed today that was not.
2. **Switches.** `passes.gatekeeper` and `passes.canon`: names, values, defaults, what each changes, how to revert. Anything described as a switch that does not exist?
3. **Call-count table.** Take each row and derive the count yourself from the code for P = 1, 2, 4 and 9 actions, per-action and batch (batch size, single-action behaviour, fallback). Check each condition that adds a call (structured-output retry, validator regeneration and its limit, private canon checked separately, pending beats, images on, batch fallback) and each that removes one (saved ruling on retry, no rules, no pending beats, take-as-fact and exception bypasses). Is moderation counted once per turn or per action, and does the code agree? Post-publish calls (extraction, summary, beat check, image prompt): attributed to the right role and marked as not blocking publication? Canon compression counts for separate and combined, public only and public plus private. List every cell that is wrong or that states a number where the code makes it conditional.
4. **Experimental section.** Still accurate after the four rounds of the Jev job: where the rule is enforced, the canonical matching rule, the dropped hidden override on save, the preflight message; nothing implying Jev is a default or recommended.
5. **Images.** Which role writes image prompt text and which renders; the video role's state; consistent with `media-generation.md`.
6. **Spend caps.** Usage logged per declared role including billed failures; a response without a provider cost recorded as zero and not counted; concurrent overshoot. Each statement against the code with file and line. Does the page promise anything the code does not enforce?
7. **Turn loop.** The moderation paragraph matches the code and links to the recovery section; no stale statement left on the page (the brief believed one said there is no validator; the builder found none: confirm).
8. **Stale comment.** The builder found no "Phase 1" comment in `roles.ts` describing the original role list. Search yourself: is there any comment in that file that is now false? Report only; do not edit.
9. **Mechanics.** Links root-relative without `/docs`, no brace outside a code span or fenced block, docs build clean.
10. The builder left task 6.1 unticked because typecheck failed in files of other jobs in progress and because the comment was not found. Is the documentation itself complete against the task text?

## Scope
- **Do:** read; from `docs` run `npm run build`; from `apps/web` run `npx vitest run src/lib/ai/roles.test.ts --configLoader native --pool threads`. Write only the review note under `handoffs/`.
- **Known concurrent work:** typecheck currently fails only in dice turn panel and dice settings files that two builders are editing (`dice-controls.tsx`, `dice-panel-data.ts`, `settings/page.tsx`); it is not part of this review and need not be run.
- **Do not:** edit any source, doc, spec or test; run database commands, the web app build, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-model-tiers-6-1-docs-review.md`: ranked findings with the doc line and the code location, a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
