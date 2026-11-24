# Handoff: model tiers Phase A, re-review 3 (one finding)

**From:** Manager  **To:** Reviewer (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` Phase A re-review 3

## Goal
Close out the tier settings review. The earlier reviewer session ran on the other account, which is out of usage until 1:48 PM, so this is a fresh session: everything you need is in the files below.

## Read first
- `handoffs/2026-11-22-done-model-tiers-phase-a-review.md`: the original review and "Re-review 1" and "Re-review 2". Findings 1, 2 and 4 are closed. Finding 3 was left open in Re-review 2 (pending form edits dropped for every field when any committed value changes).
- `handoffs/2026-11-22-done-model-tiers-phase-a.md`, section "Round 6"
- `apps/web/src/lib/ai/roles.ts` (`reconcileModelFormState`, `countTierOverrides`, `resolveInheritedModel`), `roles.test.ts`, `apps/web/src/app/stories/[storyId]/model-settings.tsx`, `tier-model-picker.tsx`, `role-model-picker.tsx`

## Questions to answer
1. Is finding 3 closed? After a refresh that changes one committed field, do the tracked state, the picker keys and what the form submits agree for every role and tier? Try: the Re-review 2 probe; a field whose committed value changes to the value the user had pending; a field cleared on the server while a pending edit exists; a tier change committed while a role in that tier has a pending edit; two refreshes in a row.
2. Did round 6 change anything outside `roles.ts` and its test, or reopen findings 1, 2 or 4?
3. Would the new tests fail if reconciliation went back to resetting the whole form?

## Scope
- **Do:** read; run `npx vitest run src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" src/lib/engine/stories.test.ts src/lib/engine/premise.test.ts src/lib/engine/premise-schema.test.ts --configLoader native --pool threads` and `npm run typecheck` from `apps/web`; report the full suite as observed (the bake-off tests are mid-edit by a job that was cut off by a usage limit and may fail). Write only under `handoffs/`.
- **Do not touch:** any source, spec or config file. No build, no network.

## Return format
Append a "Re-review 3" section to `handoffs/2026-11-22-done-model-tiers-phase-a-review.md` with findings by `file:line`, real check output and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat it in your final message.

## If blocked
Say what you could not check and why.

## Gate
None.
