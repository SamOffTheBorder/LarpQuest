# Done note: option-number replies fixes

**By:** Codex, Builder  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-option-number-replies-fixes.md`

## Result
Done: implemented both review fixes and completed the requested checks; independent review remains pending.

## What was done
- Fixed the parser root cause: trimming before classifying lines discarded indentation, and colon/bold lines were always treated as character labels even inside an option. Preserve indentation and blank-line context; Markdown headings close the body. Indented lines remain continuations even after a blank; unindented legacy labels after a blank start a section. Unindented label-like lines directly following an option remain body text. (`apps/web/src/lib/engine/option-picks.ts`)
- Added regression cases for indented and unindented `Say:`, bold continuation, subsequent option 2, flat lists, all four legacy label shapes, and missing picks. (`apps/web/src/lib/engine/option-picks.test.ts`)
- Extended the generation harness to return entities and model ordered, filtered recent chapters. Added per-action and actual multi-action batch cases asserting Gatekeeper text and previous options, narrator ruling text, unchanged submissions and mapped proposals, original take-as-fact audit, and newest live chapter over older live and hidden, archived, and rolled-back alternatives. (`apps/web/src/lib/engine/turns.test.ts`)

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` | pass | Exit 0; Test Files 261 passed (261); Tests 3588 passed \| 3 skipped (3591); Duration 12.32s. |
| `npm run typecheck` | pass | Exit 0; `tsc --noEmit`, no errors. An earlier run failed TS2352 for the fixture cast; corrected before the passing run. |
| Mutation checks, targeted generation tests | pass | Temporarily replacing batch resolved proposal: exit 1, batch case failed; replacing per-action resolved proposal: exit 1, per-action case failed; setting previous chapter context to null: exit 1, both cases failed. Restored original bytes in a `finally` block and reran acceptance checks. |
| Branch search | pass | `rg -n 'genre\|universe_id\|media' apps/web/src/lib/engine/option-picks.ts`: no matches, rg exit 1. |

## Failed or skipped
- Three existing tests were skipped by the full suite; they were not independently run.
- First mutation script encountered a Windows decoding error (`UnicodeDecodeError` and subsequent `TypeError`); it restored the original file. Repeated with UTF-8 error replacement and obtained the results above.
- Build, git, Docker, SQL and live-place writes were not run, as instructed. Independent review is pending.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending, different model (Sol).

## Next
Manager to request independent re-review and run the reserved build before any promotion gate.
