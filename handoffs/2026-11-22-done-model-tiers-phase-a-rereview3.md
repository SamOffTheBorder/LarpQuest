# Done note: model tiers Phase A re-review 3

**By:** Codex Reviewer lane  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-model-tiers-phase-a-rereview3.md`

## Result

Done: APPROVE the scoped Round 6 fix; finding 3 is closed and findings 1, 2 and 4 remain closed.

## What was done

- Appended the requested Re-review 3 findings, evidence and limitations to `handoffs/2026-11-22-done-model-tiers-phase-a-review.md`.
- Read the Round 6 helper, tests and picker/action wiring; re-ran the existing inspected offline probe, including 60 field-refresh cases and in-memory mutation of the reconciliation helper.
- Added a review claim to `handoffs/STATUS.md` and captured check output in four `handoffs/2026-11-22-model-tiers-rereview3-*.log` files. No source/spec/config edits.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Five-file Vitest command, exact handoff arguments | pass, exit 0 | `Test Files  5 passed (5)`; `Tests  137 passed (137)`; focused log |
| `npm run typecheck` | pass, exit 0 | `> tsc --noEmit`; typecheck log |
| Full `npm test -- --configLoader native --pool threads` | pass, exit 0 | `Test Files  123 passed (123)`; `Tests  1295 passed (1295)`; full log |
| Refresh/picker agreement and test strength | pass, exit 0 | 60 role/tier cases passed; actual partial-refresh test rejects old whole-form reset with `+ undefined - 'pending/B'`; probes log |
| Exact Round 5-to-6 source inventory | limited | No isolated prior-round snapshot/commit available; Round 6's reported inventory is consistent with inspected behavior, but cannot be independently certified. |

## Failed or skipped

No requested check failed. Two setup diagnostics failed and were corrected: status-table patch context mismatch (no write), and `rg` literal wildcard path (`The filename, directory name, or volume label syntax is incorrect. (os error 123)`). Build, browser/keyboard and DOM integration, network, model/paid calls, database commands, graph generation, commits and promotion were skipped. Full test discovery covers `src/**/*.test.ts`, not standalone scripts tests. See the appended review for provenance and synthetic hook-state probe limits.

## Questions for the owner

None.

## Review

**Reviewer:** Codex Reviewer lane, independently reviewing the Builder's implementation; this done note awaits Manager review.
- No new fix-now or owner-decision findings. Finding 3 closed at `apps/web/src/lib/ai/roles.ts:179`; new regression at `roles.test.ts:57` detects the previous root cause, whole-form replacement on a single committed-field change.
- Detailed file/line evidence and all requested answers: `handoffs/2026-11-22-done-model-tiers-phase-a-review.md`, Re-review 3.

## Next

Manager to review the note, close the review claim, and perform the reserved build and Manager/owner browser acceptance. No promotion authorized by this review.
