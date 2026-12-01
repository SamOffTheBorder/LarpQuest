# Done note: fight-chapter owner decisions

**By:** Codex (Builder)  **Date:** 2026-11-30  **Handoff:** `handoffs/2026-11-30-builder-fight-chapter-owner-decisions.md`

## Result
Done; tasks 8.1–8.6 are implemented and await independent review.

## What was done
- 8.1: Changed `opening_call` to 1–5 stops and removed its minimum line; retained `before_first_blow` behavior (`apps/web/src/lib/engine/turn-modes.ts`).
- 8.2: Added tracked and untracked regeneration tables with own-property lookups, preserving tracked text and the registered values (`apps/web/src/lib/engine/turn-modes.ts`). Root cause: the previous single table always described tracked pools even when the story had no resource label.
- 8.3–8.4: Updated campaign Reality Check and Options instructions (`apps/web/src/lib/engine/turn-modes.ts`).
- 8.5: Added coverage for pacing, both regen variants, fallbacks and campaign wording. Updated old opening-call assertions in `turn-modes.test.ts` and old percentage assertions in `combat-pause-and-regen.test.ts` to supply a tracked label (`apps/web/src/lib/engine/turn-modes.test.ts`, `apps/web/src/lib/engine/combat-pause-and-regen.test.ts`).
- 8.6: Updated pacing, regeneration, Reality Check and Options documentation (`docs/docs/architecture/turn-modes.md`). Checked off 8.1–8.6 only (`openspec/changes/fight-chapter-structure/tasks.md`).

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads --maxWorkers 4` | pass | Test Files 262 passed (262); Tests 3625 passed, 3 skipped (3628). |
| `npm run typecheck` | pass | `tsc --noEmit`, exit 0. |
| `npx openspec validate fight-chapter-structure` | pass | `Change 'fight-chapter-structure' is valid`. |
| Web and docs builds | skipped | Handoff assigns both builds to Manager; sandbox hits `spawn EPERM`. |

## Failed or skipped
The initial test run failed one test: `renders budget, stop and fight rules without copying untrusted text`, because the `opening_call` minimum line had not been replaced. Corrected it and reran: all 262 test files passed. Three tests were skipped by the test suite. Builds were not run as instructed. The template's append-only project-log instruction was skipped because the handoff limits edits to its explicit scope and the done note.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending; a different agent must review the changes.

## Next
Manager to arrange independent review and run the web and docs builds under task 8.8. The existing `play-rules.tsx` help text still says 2–5 for `opening_call`; that file is outside this handoff's scope.
