# Done note: fight-chapter structure fixes

**By:** Codex, Builder  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-builder-fight-chapter-structure-fixes.md`

## Result
Done: implemented both scoped review fixes; independent review remains pending.

## What was done
- Fixed inherited-key fallback: ordinary object bracket lookup previously resolved prototype properties as registered values, yielding nonboolean split eligibility and incorrect prompt content. Own-property lookup now covers pause instructions, budget, split permission, first-stop instruction and regeneration (`apps/web/src/lib/engine/turn-modes.ts`). `readCombatPause` preserves nonempty stored strings for lookup fallback; `registeredCombatPauseValues()` uses `Object.keys`, which lists own keys only.
- Added regression cases for `constructor`, `toString`, `__proto__` and `hasOwnProperty`, covering split eligibility, full default prompt including first-stop behavior, instruction and budget, registry, stored-value reading, and regeneration fallback (`apps/web/src/lib/engine/turn-modes.test.ts`).
- Strengthened null and omitted resource-label assertions to check the full untracked exertion line and reject the tracked exertion instruction. The original partial substring assertion could pass even if an invented resource was appended (`apps/web/src/lib/engine/turn-modes.test.ts`).

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads --maxWorkers 4` | Pass, exit 0 | `Test Files  262 passed (262)`; `Tests  3621 passed \| 3 skipped (3624)`; duration 17.10s. Run before the final additional `readCombatPause` assertion. |
| `npx vitest run src/lib/engine/turn-modes.test.ts --configLoader native --pool threads --maxWorkers 4` | Pass, exit 0 | After that assertion: `Test Files  1 passed (1)`; `Tests  66 passed (66)`; duration 146ms. |
| `npm run typecheck` | Pass, exit 0 | `tsc --noEmit`; no diagnostics, including after the final assertion. |
| `npm run build` | Skipped | Handoff reserves build for Manager. |

## Failed or skipped
- Vitest reported three skipped tests in the full suite; no executed tests failed.
- A preliminary PowerShell search using brace expansion failed with `Missing argument in parameter list`; a corrected search of both named files succeeded.
- Build was not run as instructed. The template's suggested project-log append was skipped because the handoff restricts edits to the specified implementation/test files and this done note.

## Questions for the owner
- None.

## Review
**Reviewer:** Manager (Claude Opus), not the author (Codex Terra). 2026-11-30 19:57 CST. **APPROVE.**
- `ownTableValue` (`Object.hasOwn`) is the single lookup path for the pause instruction, budget, minimum line, auto-split and regen tables. No conditionals on specific values were added, so the dispatch-table design is unchanged.
- `registeredCombatPauseValues()` uses `Object.keys`, which lists own keys only. `readCombatPause` passes the raw string through to the guarded lookups, which is correct.
- Pre-existing, not in scope: the content rating, conflict policy and pacing lookups (`turn-modes.ts` about 376-379) still use bracket access with `??`. They have the same theoretical weakness against malformed stored config. Logged as a follow-up, not fixed here.
- Manager checks, outside the sandbox: `npm test` 262 files / 3621 passed / 3 skipped; `npm run typecheck` exit 0; `npm run build` exit 0.

## Next
Manager: obtain independent review of the fixes and run the reserved build.
