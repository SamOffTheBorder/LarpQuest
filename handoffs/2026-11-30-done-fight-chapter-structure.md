# Done note: fight-chapter structure

**By:** Codex, Builder  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-builder-fight-chapter-structure.md`

## Result
Partly done: the scoped implementation and documentation were written, but the required application build failed with `spawn EPERM`, and the exact full-suite command did not pass because tests timed out.

## What was done
- Tasks 1.1–1.5: added `opening_call`, stop-budget and auto-split lookup tables, carried-stop prompt lines, and shared story-specific fight craft and exertion instructions in `apps/web/src/lib/engine/turn-modes.ts`. The previous chapter supplies only a parsed integer to the prompt.
- Task 1.6: added prompt, lookup, stop-count, injection, resource and fight-rule tests in `turn-modes.test.ts`; updated the four-value and budget expectations in `combat-pause-and-regen.test.ts`.
- Tasks 2.1–2.5: added `readPreviousFightStop` in `turn-modes.ts`, reading the last fight line after the last exact STATUS heading; wired it and the combat-pause auto-split gate into `turns.ts`; added helper and eligibility tests. Root cause addressed: the automatic continuation could override player-steered fight pauses, and previous-chapter text could not safely be copied into the system prompt.
- Tasks 3.1–3.6: added campaign scene line, scaffolding guidance, fight phases, resource-sensitive standings, fight line, closing call and spoiler guidance, with prompt tests.
- Tasks 4.1–4.4: added the registry-driven settings choice and help; confirmed both validators use the registry and added acceptance tests; added Options and standings parser compatibility tests. No parser change was made.
- Tasks 6.1–6.2: documented pause values, budgets, carried counts, split eligibility, fight craft and campaign structure in the turn-modes and turn-loop architecture docs.
- Task 7.2 and previously validated task 7.3 are ticked. Task 7.1 remains unticked because the exact full test command and the app build did not pass. Tasks 1–4 and 6.1–6.2 were ticked in the change task list.

Files changed: `apps/web/src/lib/engine/turn-modes.ts`, `turn-modes.test.ts`, `turns.ts`, `combat-pause-and-regen.test.ts`, `mode-switching.test.ts`, `option-picks.test.ts`; `apps/web/src/lib/import/campaign-config-hxh.test.ts`, `chapter-parser.test.ts`; `apps/web/src/app/stories/[storyId]/play-rules.tsx`; `docs/docs/architecture/turn-modes.md`, `turn-loop.md`; `openspec/changes/fight-chapter-structure/tasks.md`; this done note and the done-note log.

## Checks
| Check | Result | Real output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` from `apps/web` | Fail | First run: 2 failed, 3615 passed, 3 skipped; one outdated prompt assertion and one 5000ms timeout. The assertion was updated. Later exact-command runs: 1 failed, 3616 passed, 3 skipped, then 14 failed, 3603 passed, 3 skipped; failures reported test or hook timeouts. |
| `npm test -- --configLoader native --pool threads --maxWorkers 4` from `apps/web` | Pass, exit 0 | `Test Files  262 passed (262)`; `Tests  3617 passed | 3 skipped (3620)`; duration 36.30s. |
| Focused six-file test run with `--configLoader native --pool threads --maxWorkers 4` | Pass, exit 0 | `Test Files  6 passed (6)`; `Tests  156 passed (156)`; duration 372ms. This ran after the final test additions. |
| `npm run typecheck` from `apps/web` | Pass, exit 0 | `tsc --noEmit` completed without errors. |
| `npm run build` from `apps/web` | Fail, exit 1 | `Compiled successfully in 7.7s`; `Completed runAfterProductionCompile in 758ms`; `Running TypeScript ...`; `spawn EPERM`. Run once as required by the handoff. |
| `npm run build` from `docs` | Pass, exit 0 | `[SUCCESS] Generated static files in "build".` Docusaurus also reported its update check could not access the local update config store. |
| `npx openspec validate fight-chapter-structure` | Pass, exit 0 | `Change 'fight-chapter-structure' is valid` |
| `rg -n -i 'anime|manga|fantasy|sci-fi|science fiction|naruto|hunter x hunter' apps/web/src/lib/engine/turn-modes.ts` | No matches, exit 1 | No output. This checks the listed terms, not an exhaustive vocabulary of possible genre or media names. |

## Failed or skipped
The exact full-suite command failed on timeouts after the outdated assertion was corrected; the full suite passed with four workers. The app build compiled but failed starting its TypeScript subprocess with `spawn EPERM`; it was not retried because the handoff specified one build. The Manager must rerun the required build and determine whether the exact full-suite command passes in the Manager environment. The focused tests were run after the final test-only additions; the full-suite pass preceded those additions. Voice Lab and Manager-only tasks 6.3–6.4 were out of scope.

## Questions for the owner
- None raised by this implementation. Reality Check wording remains an existing owner decision outside this handoff.

## Review
**Reviewer:** Pending independent review by a different agent.

## Next
Manager: run the required app build and full suite in an environment without the observed subprocess and timeout failures, then arrange independent review before promotion or commit.
