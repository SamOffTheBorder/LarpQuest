# Done note: dice Phase C9 reserved binding rule

**By:** Codex (Builder)  **Date:** 2026-11-23  **Handoff:** handoffs/2026-11-22-builder-dice-phase-c9-reserved-binding-rule.md

## Result
Done for the C9 handoff scope; independent review remains pending.

## What was done
- Added `DICE_OUTCOME_BINDING_RULE_ID`, `RESERVED_ENGINE_RULE_IDS` and `isReservedEngineRuleId` in `apps/web/src/lib/engine/rules/reserved.ts`, with a registry test.
- Root cause: rule lookup previously used the last rule for every id regardless of source, and all flags went through canon exception suppression. The engine now ignores non-engine rules bearing reserved ids and bypasses exception suppression for reserved flags, while retaining existing behavior for other ids (`apps/web/src/lib/engine/rule-engine.ts`).
- Added tests for three exception scopes, research/user collisions and both orders, missing engine rules, filtering, and ordinary rules. The ordinary comparison pins varied outputs and uses the prior applicability filter and existing suppression helper (`apps/web/src/lib/engine/rule-engine.test.ts`).
- Ticked task 4.7 as directed (`openspec/changes/dice-roll-system/tasks.md`). Its text also mentions validator reader diagnostics, which are outside this handoff and were not implemented here; Manager should track that remaining work under the validator job.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Tests before implementation | Expected failure | `Test Files 1 failed | 1 passed (2); Tests 5 failed | 15 passed (20)`. Three exception cases: `expected [] to have a length of 1 but got +0`; research and user collision cases received `severity: log` without `visibility: gm` instead of block/gm. The registry and ordinary behavior tests passed before the engine change, as expected; assertions for missing engine and filtering were after the collision assertion and thus not reached in that run. |
| Full suite | Pass | `Test Files 166 passed (166); Tests 2102 passed (2102)`; exit 0. |
| `npm run typecheck` | Pass | `tsc --noEmit`; exit 0. |
| `npx --no-install openspec validate dice-roll-system` | Pass | `Change 'dice-roll-system' is valid`; exit 0. |

## Failed or skipped
The first setup attempt used project-root paths while already in `apps/web`: four PowerShell writes failed with `Could not find a part of the path`; no files were written by those commands. The subsequent test command ran only the original tests (`1 passed`, `13 passed`) and was not the requested pre-change test; corrected setup and the actual failing run are recorded above. Build, model calls, database commands and validator diagnostics were skipped as directed. Existing unrelated working-tree changes were preserved.

## Questions for the owner
None.

## Review
**Reviewer:** Pending independent review.

## Next
Manager: arrange independent review and ensure validator reader diagnostics remain tracked despite the requested 4.7 checkbox.
