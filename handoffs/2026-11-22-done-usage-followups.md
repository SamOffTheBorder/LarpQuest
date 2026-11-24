# Done note: usage follow-ups

**By:** Codex, Builder (GPT-6)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-22-builder-usage-followups.md`

## Result
Done: implemented the scoped follow-ups and passed the requested checks; independent review remains outstanding.

## What was done
- Restricted cost strings to trimmed decimal notation with an optional exponent. Root cause: JavaScript `Number` accepts hexadecimal, binary, octal and signed strings as well as decimal strings (`apps/web/src/lib/ai/gateway.ts`).
- Mapped `InsufficientRoleError` from baseline generation to the page's not-found response. Root cause: the generic generation error handler rendered the role error's message (`apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx`).
- Extended gateway accounting tests for cost samples, error types/messages, recorder row contents, direct success-path awaits and invalid-schema recording; added the budget guard assertion and baseline page tests (`gateway.test.ts`, `baseline.test.ts`, `page.test.ts`). JSON error/stream payloads serialize non-finite numbers to null; the embedding success fixture also exercises the actual non-finite values.

## Checks
| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| Hexadecimal case before fix | Expected failure, exit 1 | `costUsd`: expected `0`, received `16`; 1 failed, 77 skipped. |
| Baseline page before fix | Expected failure, exit 1 | `promise resolved ... instead of rejecting`; rendered `role denied`; 1 failed, 2 passed. |
| Scoped tests after fix | Pass, exit 0 | 3 test files passed; 90 tests passed. |
| `npm test -- --configLoader native --pool threads` | Pass, exit 0 | Test Files 166 passed (166); Tests 2106 passed (2106). |
| `npm run typecheck` | Pass, exit 0 | `tsc --noEmit`; no diagnostics. |

## Failed or skipped
- The two pre-fix failures above were intentional regression demonstrations. No final checks failed.
- No build, dev server, database command, network/model call, branch, commit, or dependency change was made, per handoff. The template's project-log append was skipped because the handoff limits writes to the named source/test files and this done note.

## Questions for the owner
- None.

## Review
**Reviewer:** Pending independent review by a different agent.

## Next
Manager to arrange independent review and close the task.
