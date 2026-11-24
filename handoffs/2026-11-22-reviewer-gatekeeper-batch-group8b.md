# Handoff: review the one-call Gatekeeper batch (group 8, part 2)

**From:** Manager  **To:** Reviewer (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `model-tiers-and-pass-consolidation` tasks 8.2 and 8.4, review 1

## Goal
Decide whether the opt-in batch mode rules a turn's unruled actions correctly in one call, falls back safely, saves through the part 1 mechanism, and leaves a story with the switch off exactly as it was after part 1. This is a correctness review of our own application code and tests.

## Read first
- `handoffs/2026-11-22-builder-gatekeeper-batch-group8b.md` (the brief, eight binding Manager decisions) and `handoffs/2026-11-22-done-gatekeeper-batch-group8b.md`
- Part 1 for context: `handoffs/2026-11-22-done-gatekeeper-rulings-group8a.md` and its review note
- `openspec/changes/model-tiers-and-pass-consolidation/design.md` D3a, `specs/gatekeeper/spec.md`, tasks 8.2 and 8.4
- `apps/web/src/lib/ai/gatekeeper-batch-schema.ts`, `apps/web/src/lib/engine/gatekeeper.ts`, `turns.ts` (`evaluateTurnProposals`), `apps/web/src/lib/ai/roles.ts` (the `passes` key), `settings-actions.ts`, `model-settings.tsx`, and their tests
- `CLAUDE.md` constraints 1, 6, 7, 8

## Manager evidence
3:36 PM: full app suite 1487 of 1487 (125 files), typecheck clean. No migration or SQL in this part. The builder kept before-images of the files it touched under `handoffs/logs/group8b-before/`, which you can diff against the current files to isolate this job from the other uncommitted work in the tree. Note for question 5: with nine actions the builder sends a second batch containing one action (8 + 1) instead of using the per-action call for the remainder; say whether that matters.

## Questions to answer
1. **Switch off.** With `passes` absent or `per_action`, is every call, prompt (fence ids normalized), usage row, saved ruling and `proposals` row identical to part 1? Did any existing test expectation change, and was the change justified?
2. **Exact coverage.** Can a batch response that omits an action, repeats one, names an id from another turn or batch, or adds an entry ever be accepted or partly saved? Is each entry validated against the existing per-action schema before it is saved?
3. **Attribution inside a batch.** Can the model's ruling for one action be saved against another action (id mix-up, ordering assumption, entity shown for the wrong action)? Is each action's entity and proposal presented unambiguously, and is all untrusted text fenced with fresh ids?
4. **Identity.** Is a batch ruling saved under the same hash the per-action path computes, so each mode reuses the other's rulings? Does anything that influences a batch ruling escape the hash (for example, the other actions in the same batch: is it acceptable that an action's saved ruling was made in the presence of siblings that later change)?
5. **Failures.** Twice-invalid output: are per-action calls made for exactly that batch's actions, saved with mode `per_action_fallback`, with the visible `FALLBACK` ruling still produced on a per-action parse failure? Transport, auth, timeout, budget: no fallback call, nothing saved for that batch, the turn fails retryably, and all in-flight calls settle before the failure is exposed (the part 1 R1 rule)? What is the worst-case number of calls for a turn with 4 and with 9 actions?
6. **Usage and budget.** One usage row per physical batch attempt with role `gatekeeper`; budget checked before each attempt; no invented per-action rows.
7. **Privacy.** Under private context, are the `proposals` rows from a batch the fixed sentence and nulls? Does the batch prompt put GM-only rules anywhere a member can later read? Does the larger combined prompt change what is sent to the provider compared with the sum of the per-action prompts (anything new)?
8. **Settings.** Who can set the switch; is it preserved on profile application and tier clearing; does a config without the key round-trip unchanged; is the mode read once per generation?
9. **Tests.** Which tests fail if exact coverage were removed, if the fallback ran on a transport error, if batch rulings were saved under a different hash, if the switch defaulted to on? Name any that would not.
10. Docs and task text match the code? No genre, universe or media-type branch, no hardcoded model id?

## Scope
- **Do:** read; run `npx vitest run src/lib/ai/gatekeeper-batch-schema.test.ts src/lib/engine/gatekeeper.test.ts src/lib/engine/turns.test.ts src/lib/ai/roles.test.ts "src/app/stories/[storyId]/settings-actions.test.ts" --configLoader native --pool threads`, the full suite, and `npm run typecheck` from `apps/web`. You may add reproducers under `handoffs/logs/`. Write only under `handoffs/`.
- **Do not touch:** any source, spec, migration or config file. No `supabase` commands, no build, no network, no model calls, no database access.

## Return format
Write `handoffs/2026-11-22-done-gatekeeper-batch-group8b-review.md`: ranked findings with `file:line`, each marked fix-now or owner-decision, real check output, and a one-line verdict: APPROVE or CHANGES NEEDED. Repeat verdict and findings in your final message.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
