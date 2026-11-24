# Handoff: review dice Phase C job C9 (reserved engine rule ids)

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.7, review 1

## Goal
Decide whether the rule engine now protects a reserved engine rule id (`dice.outcome_binding`) against the two ways a story could defeat it (a canon exception suppressing its flags; a research or user rule with the same id replacing its severity), and whether every other rule behaves exactly as before. Read only: you write one review note and change nothing else.

## Read first
- `handoffs/2026-11-22-builder-dice-phase-c9-reserved-binding-rule.md` (five binding decisions) and `handoffs/2026-11-22-done-dice-phase-c9-reserved-binding-rule.md`
- `apps/web/src/lib/engine/rules/reserved.ts`, `reserved.test.ts`, `apps/web/src/lib/engine/rule-engine.ts`, `rule-engine.test.ts`; the version before: `git diff -- apps/web/src/lib/engine/rule-engine.ts` (note: one line of that diff, the `visibility` spread, is earlier accepted work, not this job)
- Read only: `rules/exceptions.ts`, `rules/types.ts`, `rules/applicability.ts`, `rules/standard-pack.ts`, and every caller of `evaluateRules` and `applicableRules` (search `apps/web/src`)
- "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md`, point 7; `CLAUDE.md` constraint 1

## Questions to answer
1. **Decision 2.** With rules handed in any order: the engine rule supplies severity and visibility for a reserved id; a research or user rule with that id never does; with no engine rule a violation for that id yields no flag. Check both `evaluateRules` and `applicableRules`. Two engine rules with the same reserved id: which wins, and does it matter?
2. **Decision 3.** A flag of a reserved id survives story-wide, entity-scoped and capability-scoped exceptions. Is the check on the flag's rule id sound given decision 2 (can a flag carry a reserved id without having come from an engine rule)?
3. **Unchanged for everything else.** For rule sets with no reserved id, is the output of both functions provably identical to before (compare the code paths; then judge the builder's comparison test: does it really compare against the previous logic, or against itself)? Does any existing caller pass a rule set where the new filter changes the result today?
4. **Other paths.** Is there any other place where rules are looked up by id, merged, de-duplicated or where a flag's severity is derived (validator, compact validator contract, rule visibility split, publication of flags) that would let a research rule with the reserved id through, or let an exception suppress the flag after `evaluateRules`? List each with file and line and say whether it is in this job's scope or the validator job's.
5. **Constraint 1 and literals.** The id is spelled once, in the registry; no branch on genre, universe or model.
6. **Tests.** Which test fails if: the suppression bypass were removed; the `applicableRules` filter were removed; the `ruleById` filter were removed; a non-reserved rule stopped being suppressible. Name any that would not. Run the two test files and the full suite.
7. **Task tick.** Task 4.7's text also says "Protect reader diagnostics through `validator.ts`", which this job did not do. The Manager has unticked 4.7 for that reason: say whether anything else in the task text is unmet.

## Scope
- **Do:** read; read-only git; from `apps/web`: `npm test -- --configLoader native --pool threads src/lib/engine/rule-engine.test.ts src/lib/engine/rules/reserved.test.ts`, the full suite the same way, `npm run typecheck`. Write only the review note.
- **Do not:** edit any source, test, spec or task file; run database commands, builds, a dev server, model or network calls, git commands that change anything. Other agents are editing `gatekeeper.ts`, `context.ts`, `gateway.ts` and docs.

## Return format
Write `handoffs/2026-11-23-done-dice-phase-c9-reserved-binding-rule-review.md`: ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
