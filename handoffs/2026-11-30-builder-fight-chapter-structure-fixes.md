# Handoff: fight-chapter structure, review fixes

**From:** Manager (Claude Opus)  **To:** Builder (Codex, Terra)  **Date:** 2026-11-30

## Goal
Fix the two fix-now findings from the Sol review of the fight-chapter engine work. Nothing else.

## Read first
- `handoffs/2026-11-30-done-review-fight-chapter-structure.md`, section "Review", findings 1 and 2 (the full reasoning and the reviewer's in-memory probe results)
- `openspec/changes/fight-chapter-structure/design.md` D4 (every unregistered pause value resolves as `turning_point`) and `tasks.md` 1.3, 1.6, 2.4
- `apps/web/src/lib/engine/turn-modes.ts`: `COMBAT_PAUSE_BUDGET_LINES`, `COMBAT_PAUSE_ALLOWS_AUTO_SPLIT`, `combatPauseAllowsAutoSplit` (about lines 211-219), the instruction, budget and regen lookups in the prompt builder (about lines 388-397), `isTurningPointEligible`
- `apps/web/src/lib/engine/turn-modes.test.ts` near line 52 (the untracked exertion assertion)

## Work in
- **The working tree on branch `work/storyforge-2026-11-23`.** This is a development branch, not a live or production target. No git commands; the Manager reviews and commits.
- **Revert path:** the Manager can restore the pre-fix state from the current working tree diff. Keep your edits to the files listed under Scope.

## Scope
1. **Finding 1: inherited object keys.** Every lookup keyed by a stored pause value (and the regen lookup next to it, which has the same weakness) must treat only the table's own keys as registered. A value such as `constructor`, `toString`, `__proto__` or `hasOwnProperty` must behave exactly like an unknown value such as `sudden_death`: default turning-point instruction, turning-point budget line, `combatPauseAllowsAutoSplit` returns boolean `true`, and `isTurningPointEligible` returns a boolean. Use own-property checks (`Object.hasOwn`) or prototype-free tables, one approach, applied the same way to every lookup of this kind in `turn-modes.ts`. Also confirm `readCombatPause` and `registeredCombatPauseValues()` are not fooled by inherited keys; fix them the same way if they are. Keep the registered behavior and the dispatch-table design unchanged (no conditionals on specific values).
2. **Regression tests for finding 1** in `turn-modes.test.ts` (or `combat-pause-and-regen.test.ts` if that is where the lookups are tested): for each of `constructor`, `toString`, `__proto__`, the auto-split lookup returns strictly `true`, eligibility returns strictly a boolean matching `turning_point`, and the prompt contains the default instruction and the turning-point budget line.
3. **Finding 2: untracked exertion test.** For a null and an omitted resource label, assert the complete selected untracked exertion line (exact string from the table), and assert the prompt does not contain the tracked exertion line. Keep this distinct from campaign STATUS lines that legitimately mention resource columns.

## Out of scope (do not touch)
- Any other file, behavior, wording or task. No new packages. No `experiments/voice-lab/`, no docs unless a docs sentence becomes wrong (the reviewer says the docs' fallback claim is correct once finding 1 is fixed, so none is expected).
- No story `turn_config` changes, no database, no servers, no git.

## Checks
From `apps/web`:
- `npm test -- --configLoader native --pool threads --maxWorkers 4` (the plain command timed out in your sandbox last time; report which you ran)
- `npm run typecheck`
- Do **not** run `npm run build`; the Manager runs it (your sandbox hits `spawn EPERM`).

## Return
Done note at handoffs/2026-11-30-done-fight-chapter-structure-fixes.md (template `~/.agents/templates/done-note.md`): what changed per finding, files changed, checks with real output, anything skipped.

## When blocked
Stop and write the blocker in the done note. Do not guess at design changes.
