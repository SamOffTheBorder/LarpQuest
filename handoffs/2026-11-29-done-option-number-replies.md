# Done note: option-number replies

**By:** Codex, Builder  **Date:** 2026-11-29  **Handoff:** `handoffs/2026-11-29-codex-builder-option-number-replies.md`

## Result
Done; implementation and requested checks completed, pending independent review.

## What was done
- Root cause: the Gatekeeper prompt contained Proposal, Progression model, Universe rules, Proposing entity and optional Usable checks, but neither it nor the Narrator was told that a bare number picked from the prior chapter's options.
- Added parsing, character-specific extraction, and generation-time resolution in `apps/web/src/lib/engine/option-picks.ts` and tests in `option-picks.test.ts`.
- Threaded the latest live chapter and resolved proposals through batch and single evaluation in `turns.ts`, preserving original submissions and take-as-fact audit text. Added the optional untrusted previous-options section in `gatekeeper.ts`, and campaign instructions in `turn-modes.ts`, with corresponding tests.
- Ambiguous free-form phrasing such as `I take option 3 and then run` remains unchanged. First-name matching requires a unique section; unresolved numbers leave the original proposal unchanged.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npm test -- --configLoader native --pool threads` | pass | `Test Files 261 passed (261)`; `Tests 3578 passed, 3 skipped (3581)`; exit 0. |
| `npm run typecheck` | pass | `tsc --noEmit`; exit 0, no diagnostics. |
| `rg -n "genre|universe_id|media" apps/web/src/lib/engine/option-picks.ts` | pass | No matches; exit 1. |
| `npm run build` | skipped | Explicitly reserved for Manager. |

## Failed or skipped
Three tests were skipped by the existing test suite. Build was not run as instructed. An incidental search of `handoffs` reported `Access is denied` for `handoffs\logs\pytest-tmp-quirks`; the required source and acceptance checks were unaffected. An incidental attempted read of a nonexistent skill path also failed with `Cannot find path`; the actual ponytail skill was read successfully. No independent review was performed by the author.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending, different model (Sol)

## Next
Manager to arrange independent review and run the reserved build.
