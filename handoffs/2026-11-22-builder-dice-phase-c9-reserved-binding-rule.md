# Handoff: dice Phase C job C9: a reserved engine rule that no exception can suppress

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.7 (plan job C9)

## Goal
Later in Phase C the validator will be handed one engine rule, `dice.outcome_binding`, that says "the chapter must respect the binding dice outcomes". Two existing behaviours of the rule engine would let a story defeat it: a story-wide canon exception with that rule id would suppress its flags, and a research or user rule carrying the same id would replace its severity (the last rule with an id wins). Make the rule engine protect reserved engine rule ids against both, as a general mechanism, and change nothing for any other rule.

## Read first
- `apps/web/src/lib/engine/rule-engine.ts`, `rule-engine.test.ts`, `rules/types.ts`, `rules/exceptions.ts` (shared with the Gatekeeper: do not change it), `rules/standard-pack.ts`, `rules/applicability.ts`
- "Manager review of the Phase C plan" at the end of `openspec/changes/dice-roll-system/design.md`, point 7; `design.md` D7; `handoffs/2026-11-22-done-dice-phase-c-plan.md` section 5, paragraph "Exceptions"
- `CLAUDE.md` constraint 1

## Manager decisions (binding)
1. **One small registry of reserved engine rule ids** in a new file under `apps/web/src/lib/engine/rules/` (a readonly set and a predicate). It holds one id today, `dice.outcome_binding`, exported as a named constant so later jobs import it instead of retyping it. Nothing else in the engine spells that id.
2. **A reserved id belongs to the engine.** In `evaluateRules`, when the rules handed in contain a reserved id, the rule whose source is `engine` supplies severity and visibility for that id, whatever the order; a rule with a reserved id and any other source is ignored for that id. If only non-engine rules carry a reserved id (no engine rule present), flags for that id are dropped: a story cannot mint the engine's rule. `applicableRules` removes research and user rules that carry a reserved id before they reach the validator at all.
3. **A flag of a reserved engine rule is never suppressed by a canon exception** of any scope (story-wide, entity, capability). The check sits in `evaluateRules`; `isSuppressed` and `rules/exceptions.ts` are not changed, so Gatekeeper suppression is untouched.
4. **Everything else is unchanged:** non-reserved ids keep today's behaviour exactly, including "the last rule with an id wins" and every suppression scope. No new field on `Rule`, no change to `ruleSchema`, no change to the standard pack. The functions stay pure.
5. No rule with the reserved id is added to any pack in this job; the validator job adds it per turn.

## Scope
- **Do:** the new registry file with a test; `rule-engine.ts` and `rule-engine.test.ts`; tick task 4.7 in `openspec/changes/dice-roll-system/tasks.md` when the checks pass; the done note.
- **Do not touch:** `rules/exceptions.ts`, `rules/types.ts`, `rules/standard-pack.ts`, `validator.ts`, `validator-call.ts`, `gatekeeper.ts`, `turns.ts`, anything dice, migrations, docs, `package.json`, any `.env*` file.
- Checks from `apps/web`: full suite and `npm run typecheck` (Codex in its sandbox: `npm test -- --configLoader native --pool threads`); from the repository root `npx --no-install openspec validate dice-roll-system`. No network or model call, no database commands, no build, no dev server, no new dependency, no git branch or commit steps.

## Acceptance checks
- [ ] With an engine rule of the reserved id (severity block): a story-wide exception, an entity-scoped exception and a capability-scoped exception for that id each leave the flag in place; the same three exceptions on an ordinary rule still suppress as today.
- [ ] A research rule and a user rule with the reserved id and severity `log`, placed before and after the engine rule, never change the flag's severity or visibility; alone (no engine rule) they produce no flag; `applicableRules` does not return them.
- [ ] A property-style or table test showing that for rule sets without a reserved id, `evaluateRules` and `applicableRules` return exactly what the previous implementation returned (keep a copy of the previous logic inside the test for comparison, or pin outputs for a varied fixture set: say which).
- [ ] Each new test shown failing before the change (run the tests first, paste the failing summary).
- [ ] Full suite green, typecheck exit 0, spec valid (paste totals).

## Return format
Write `handoffs/2026-11-22-done-dice-phase-c9-reserved-binding-rule.md` from `~/.agents/templates/done-note.md`: the exported names later jobs import, real check output, anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
