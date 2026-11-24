# Handoff: review dice Phase C job C7 (binding facts and the narrator's context)

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.5 (first half), review 1

## Goal
Decide whether the new pure module and the new optional context input tell the narrator exactly what a binding dice result decided, and nothing it must not know; whether a binding can ever be dropped, trimmed or reordered; and whether context assembly without dice is byte for byte what it was. Nothing calls the new input yet, so mistakes here surface only when the turn wiring lands. Read only: you write one review note and leave every other file as you found it.

## Read first
- `handoffs/2026-11-23-builder-dice-phase-c7-binding-facts-context.md` (seven binding decisions) and `handoffs/2026-11-23-done-dice-phase-c7-binding-facts-context.md` (it contains a rendered example)
- `apps/web/src/lib/engine/dice-binding.ts`, `dice-binding.test.ts`, `context.ts`, `context.test.ts`, the new `apps/web/src/lib/engine/__snapshots__/context.test.ts.snap`; `git diff -- apps/web/src/lib/engine/context.ts` (the diff from HEAD may include earlier accepted work: the brief's decisions say what this job was allowed to change)
- `apps/web/src/lib/ai/untrusted.ts`; `apps/web/src/lib/engine/resolution-models.ts` lines 1 to 12
- `handoffs/2026-11-22-done-dice-phase-c-plan.md` section 5 ("Shared internal data contract", "Context"); "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md`, points 4 and 8; `design.md` D6, D7 and the spec scenarios on binding outcomes and hidden rolls under `openspec/changes/dice-roll-system/specs/`
- `CLAUDE.md` constraint 1

## Questions to answer
1. **Unchanged without dice.** With `dice` absent and with two empty lists, is `assembleContext` identical to before in every returned field? The builder pinned three snapshots "captured before the change": check from the snapshot file and the test that they were taken from fixtures that do not pass `dice`, that they cover differing shapes (optional sections present and absent, trimming active), and that the snapshot cannot silently rewrite itself in a normal test run. Independently compare the code path: is any existing string, separator, blank line or token count altered when there is no dice input?
2. **Required and counted.** With facts: placed after the player actions and before the closing constraints; included in `requiredTokens`; overflow raises `ContextBudgetError` with correct numbers; optional material is trimmed first; no path truncates, summarises or drops a fact. Same fence and nonce as the rest of the prompt?
3. **Ordering.** `orderBindingFacts` is total and deterministic for: attached by submission order, then submission id, then roll id; unattached after all attached, by roll id; equal keys; null orders on attached facts (possible by type?); input not mutated. Does `renderBindingSections` order the facts itself, or rely on the caller (say which, and whether a caller could render them unordered)?
4. **What the narrator reads.** Read the rendered text for one fact of each kind (automatic, manual attached, manual unattached, hidden with each audience, overridden, each of the five outcomes, an unavailable check). Is each action unambiguously tied to its outcome when there are several facts (could a model attach outcome 2 to action 1)? Is the unattached GM check's objective clear without an action text? Is the instruction text faithful to decision 2 and to design D6 and D7, and is anything in it likely to make a narrator announce a roll? Is "This fact is hidden" enough, or misleading, for a hidden roll whose audience is all members?
5. **What the narrator must not get.** No faces, totals, targets, tiers, check keys, modifiers, field values, original outcome of an overridden roll, or override reason, in the type or the rendered text. Is the original outcome carried on the type only for the validator's later use (it is not rendered)?
6. **Fencing.** Action text, objective label, limits and narrative cost are fenced as untrusted; outcome wording and instructions are trusted. Try hostile values: a limit containing a fake closing fence with a guessed nonce, a heading, an instruction to ignore the outcome, newlines inside a limit, an empty string, a 10,000-character action. Does anything escape, break the structure, or let one fact's text read as another fact's outcome?
7. **`memberReadableFacts`.** The four combinations, and that it returns facts unmodified (the later validator job relies on it to keep hidden GM-only facts away from the member-facing validator batch).
8. **Constraint 1.** One wording per outcome from a single table typed over the engine's outcome tuple; no branch on a model, genre, universe or story; no dice numbers anywhere.
9. **Tests.** Name the test that fails if: a fact were moved to the optional tail; the section were omitted from the required count; the original outcome were rendered for an overridden roll; a hidden gm-only fact passed `memberReadableFacts`; ordering depended on input order. Name any that would not. Run the two test files and the full suite.
10. **Scope.** The snapshot file is an addition the brief did not list: acceptable or not, and why. Anything else outside scope touched? Task 4.5 must still be unticked.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npx vitest run src/lib/engine/dice-binding.test.ts src/lib/engine/context.test.ts --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads`, `npm run typecheck`. Throwaway probe scripts outside the repository are fine. Write only the review note.
- **Do not:** leave any source, test, snapshot, spec or task file changed (do not run vitest with a snapshot-update flag); run database commands, builds, a dev server, model or network calls, git commands that change anything. Other agents are editing `gatekeeper.ts` tests and reviewing other files.

## Return format
Write `handoffs/2026-11-23-done-dice-phase-c7-binding-facts-context-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; the rendered text you judged; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
