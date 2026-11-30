# Done: dice toggle fixes (2026-11-25)

Handoff: `handoffs/2026-11-25-builder-dice-toggle-fixes.md`. Builder: Claude Sonnet.

## What was done

1. **Finding 1.** `apps/web/src/app/stories/[storyId]/dice-actions.ts`: in `run()` the `holdsRole` check now runs before `getStoryDiceEnabled`, so a non-member gets "You may not perform this dice action." with dice on or off. `reconcileRollAction` left as is (review said nothing leaks there). Test added in `dice-actions.test.ts`: a non-member gets the identical result both ways for all three actions.
2. **Finding 2.** `apps/web/src/lib/engine/dice-switch.ts`: dropped `.catch({})` on both `current` and `dice`; a non-object `turn_config` or `dice` now throws (ZodError, same as `setStoryDiceHiddenAudience` in `stories.ts`) and nothing is written. Test added in `dice-switch.test.ts` (array, string, number, `dice` as string or array; asserts rejection and no update).
3. **Finding 4.** The covering change is `openspec/changes/dice-roll-system` (design.md covers `dice_turn_plans`; tasks 4.2/4.4 are the plan work). No task names `20261123000024_...sql` literally. Added unchecked task 4.10 to its `tasks.md`.
   `openspec validate dice-roll-system`: `Change 'dice-roll-system' is valid`

## Checks (from `apps/web`)

- Targeted: `npx vitest run dice-actions dice-switch`: 3 files, 29 tests passed.
- `npm run typecheck` FAILED, not from my files:
  `src/lib/engine/import-reference-images.test.ts(7,93): error TS2305: Module '"../../../scripts/import-reference-images.mjs"' has no exported member 'stripSecretSections'.`
- `npm test`: `Test Files 1 failed | 237 passed (238); Tests 51 failed | 3117 passed | 2 skipped (3170)`. The one failing file is `import-reference-images.test.ts` (same missing export). That test and script are outside my scope and look like another agent's in-progress work (the previous review run was green: 238/238).

## Not done / skipped

- Did not copy old files to the scratchpad to show the new tests failing on old code (by inspection: the old order returns the off message to a non-member; the old `.catch({})` writes over a malformed config instead of throwing).
- Did not touch `import-reference-images`.

## Files changed

- `apps/web/src/app/stories/[storyId]/dice-actions.ts`, `dice-actions.test.ts`
- `apps/web/src/lib/engine/dice-switch.ts`, `dice-switch.test.ts`
- `openspec/changes/dice-roll-system/tasks.md` (task 4.10)

## Open questions

None for the owner. The Manager should know the typecheck and test suite are red only because of the `stripSecretSections` export.
