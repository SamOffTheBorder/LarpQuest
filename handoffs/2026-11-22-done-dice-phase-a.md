# Done note: dice phase A

**By:** Codex, Builder  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-phase-a.md`

## Result
Partly done: Phase A implementation and focused checks pass, but the latest full suite has four failures in concurrently edited import tests, so task 1.4 remains unchecked pending a clean verification run.

## What was done
- Added bounded parser and unbound rolling in `apps/web/src/lib/engine/dice-notation.ts` and tests in `dice-notation.test.ts`.
- Added strict model configurations, dispatch, field snapshots, model rolling and grading in `apps/web/src/lib/engine/resolution-models.ts` and tests in `resolution-models.test.ts`.
- Added server-only crypto source `apps/web/src/lib/engine/dice-random.server.ts`; tests use a test-local seeded source.
- Checked tasks 1.1–1.3 in `openspec/changes/dice-roll-system/tasks.md`. No application runtime wiring or migrations were added.

## Public API for Phase B
- `dice-notation.ts`: `RandomSource` with `nextInt(minInclusive: number, maxExclusive: number): number`; `DiceNotationError`; `parseDiceNotation(input: string): DiceNotation`; `rollDice(input: string, random: RandomSource): DiceRoll`. The parsed object includes normalized and canonical strings, count, sides and constant. An unbound result includes notation, faces, dieSum, constant, total and null difficulty/outcome.
- `dice-random.server.ts`: `secureRandomSource: RandomSource`, backed by Node `randomInt` and protected by `server-only`.
- `resolution-models.ts`: `resolveResolutionModel(name: string, config: unknown): ResolutionModel`, `registeredResolutionModels(): readonly ResolutionModelName[]`, `RESOLUTION_MODELS`, `ResolutionConfigurationError`, strict schemas `noneConfigSchema`, `singleDieConfigSchema`, `dicePoolConfigSchema`, and exported `Difficulty`, `Outcome`, `FieldBinding`, `FieldSnapshot`, `ResolutionRoll`, and `ResolutionModel` types. Resolved models expose `name`, `configSchema`, `automaticChecksEnabled`, `requiresExchangeInput`, `checks`, `resolveField(checkKey, schema, entityType, values)`, `grade(faces, total, difficulty)`, and `roll(checkKey, schema, entityType, values, difficulty, random)`. Roll returns `ResolutionRoll | null`; the field snapshot contains the configured binding, rawValue and contribution.
- Also exported: `resolveField(binding, schema, entityType, values): FieldSnapshot`, `gradeSingleDie(face, total, target, sides, partialMargin, naturalCriticals): Outcome`, and `gradeDicePool(faces, hitFace, required, criticalSurplus): Outcome`.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npx --offline openspec validate dice-roll-system` | pass, exit 0 | `Change 'dice-roll-system' is valid` |
| `npm test -- --configLoader native --pool threads` from `apps/web`, initial run | pass, exit 0 | `Test Files 115 passed (115); Tests 1147 passed (1147)` |
| Same full suite, after final model interface change | fail, exit 1 | `Test Files 3 failed | 112 passed (115); Tests 4 failed | 1143 passed (1147)`; details below. |
| `npm test -- --configLoader native --pool threads src/lib/engine/dice-notation.test.ts src/lib/engine/resolution-models.test.ts src/lib/engine/genre-agnosticism.test.ts` | pass, exit 0 | `Test Files 3 passed (3); Tests 40 passed (40)` |
| `npm run typecheck` from `apps/web` | pass, exit 0 | `tsc --noEmit`; no errors. An `@ts-expect-error` type fixture checks that a registry missing an added slug is rejected. |
| No runtime wiring | pass | `rg` for the new module names outside their own files returned no matches (exit 1). |
| Final OpenSpec apply status | pass, exit 0 | `total: 29`, `complete: 3`, `remaining: 26`, `state: ready`. |
| `npm run build` | skipped | Explicitly assigned to Manager in handoff. |

## Failed or skipped
Latest full test failures occurred in another job's import area: `campaign-importer.test.ts` has two failures, both `Failed to create universe: no row returned`; `campaign-supplemental.test.ts` expected two documents but received one; `private-content.test.ts` expected `Player-facing / on the character sheet` in `'{}'`. The initial full run passed before those concurrent changes. The import job's files were not edited. Repeat the full suite after that work settles; task 1.4 stays open. Build was deliberately skipped as directed. Independent review has not been performed by the Builder.

## Questions for the owner
- None.

## Review
**Reviewer:** pending independent review by a different agent.

## Next
Manager: coordinate the import failures, rerun full verification, check task 1.4 only after it passes, and request independent Phase A review. Phase B/C remain subject to the Manager review's lock-pass prerequisite.

## Fix round 2

Addressed the independent review's fix-now findings and missing-test list. The 32-character limit now applies to the submitted input before trimming or running a regular expression. Edge ASCII whitespace is space and U+0009–U+000D, including vertical tab. Unknown entity types are checked as own properties and yield `ResolutionConfigurationError('Unknown entity type')`; configured field and value lookup never reads inherited properties. Grading formulas are unchanged. The 60,000-character mixed-whitespace regression asserts rejection in less than 50 ms. The test-local seed remains test-only; the independent review inspected the server-only cryptographic source and its unbiased Node adapter, so no structural source-inspection test was added.

Updated public API: `ResolutionModel` now exposes `readonly config: Readonly<Record<string, unknown>>`, the parsed config with defaults. `ResolutionRoll` additionally exposes `model: ResolutionModelName`, `checkKey: string`, and `modifiers: FieldSnapshot[]`; `field` remains available. Unbound `DiceRoll` now has `modifiers: []`. `resolutionFactories` is exported and its actual keys are checked against `ResolutionModelName` by a type-level assertion; the production table also uses `satisfies Record<ResolutionModelName, ...>`. Receipt and config JSON round trips are covered. Existing functions and arguments remain as described above.

Verification from `apps/web` after these fixes:

| Command | Result | Real output |
|---|---|---|
| `npm test -- --configLoader native --pool threads src/lib/engine/dice-notation.test.ts src/lib/engine/resolution-models.test.ts` | pass, exit 0 | `Test Files 2 passed (2); Tests 63 passed (63)` |
| `npm run typecheck` | pass, exit 0 | `tsc --noEmit`; no errors |
| `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files 117 passed (117); Tests 1184 passed (1184)` |
| `npm run build` | skipped | Manager runs the shared build, as instructed. |

Task 1.4 is checked off following the clean suite and typecheck; build remains the Manager's explicitly assigned step. Fixes await independent review. No migrations or runtime wiring were added. No owner questions.
