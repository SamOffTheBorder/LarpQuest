# Done: dice Phase C1, Gatekeeper check fields (task 4.1 first half; not ticked)

## What was done
- `ai/gatekeeper-schema.ts`: added `gatekeeperVerdictSchemaWithChecks(usable)`, `gatekeeperCheckRequest(parsed)`, shared `checkFieldShape(usable)` and `addCheckTupleIssues(value, ctx, path?)`, types `GatekeeperCheckRequest`, `GatekeeperCheckFields`. `gatekeeperVerdictSchema` untouched.
- `ai/gatekeeper-batch-schema.ts`: added `gatekeeperBatchSchemaWithChecks(usableById: Record<string, readonly string[]>)`, each action validated against its own list; exact coverage and bounds kept. `gatekeeperBatchSchema(ids)` untouched.
- `engine/dice-check-catalog.ts`: `usableCheckKeys(model, schema, entityType, values): string[]` (model declaration order; empty when automatic checks off).
- `engine/resolution-models.ts` (additive): optional interface method `withinRollLimits?(snapshot): boolean`, implemented by the pool model via a shared `poolCountWithinLimits` that `roll` now also uses. No behaviour change.
- Tests: new `gatekeeper-schema.test.ts`, `dice-check-catalog.test.ts`; added cases to `gatekeeper-batch-schema.test.ts` and `resolution-models.test.ts` (existing cases unedited).

## Checks
- Targeted vitest: 4 files, 61 tests passed.
- Full suite: 164 files, 2073 tests passed. `npm run typecheck` exit 0. `openspec validate dice-roll-system`: valid.
- Literal search (no model, check, stat, tier or grade literal): `grep -nE "single_die|dice_pool|'none'|\b(easy|standard|hard|extreme)\b|critical_|partial|'success'|'failure'" engine/dice-check-catalog.ts ai/gatekeeper-schema.ts ai/gatekeeper-batch-schema.ts` printed nothing (exit 1).

## Not done as decided / notes
- Nothing deviated. Batch uses a union of per-id variants, so a batch validation error message is a union error rather than a field-level one.
- Batch ids come from the keys of the map (1 to 8); uniqueness is inherent.

## Round 2 (review findings F1 to F3)
Tests were written first and shown failing (4 failed, 45 passed across the 3 files: catalog propagation test, two empty-list `not` tests, batch error-path test; foreign-key error measured 3620 characters), then fixed.
- F1 `engine/dice-check-catalog.ts` (catch block): catches only `ResolutionConfigurationError`; any other error is rethrown. Tests: config error excludes, `TypeError` from `resolveField` and from `withinRollLimits` propagates.
- F2 `ai/gatekeeper-batch-schema.ts` (line 50): `z.discriminatedUnion('submission_id', variants)`, one variant per id, strictness and bounds unchanged. Test: foreign key from another action's list gives issue path `actions[7].check_key`, whole error text 218 characters for 8 actions (asserted under 600); missing action gives a size error; duplicate gives "Each submission must occur exactly once."
- F3 `ai/gatekeeper-schema.ts` (line 36): empty list uses `z.null()` instead of `z.never()`. Tests (per-action and batch) assert no `"not"` in `z.toJSONSchema(schema, { target: 'draft-07' })`, the same call `gateway.ts:517` uses (it is inline there, not exported).
- F4 unchanged by decision; F5 and F6 untouched.
- Final: full suite 164 files, 2077 tests passed; typecheck exit 0; openspec validate: valid. Plain exports and tuple table untouched; earlier tests unchanged.
