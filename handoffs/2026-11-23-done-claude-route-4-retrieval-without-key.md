# Done note: Claude route retrieval without a key

**By:** Codex (Builder)  **Date:** 2026-11-23  **Handoff:** `handoffs/2026-11-23-builder-claude-route-4-retrieval-without-key.md`

## Result
Partly done: missing-key retrieval no longer fails the turn, but the owner/GM-visible notice needs a follow-up.

## What was done
- Root cause: turn context always invoked retrieval for nonempty query text and a positive retrieval policy; retrieval sent an embedding request even when the resolved OpenRouter key was empty.
- Added the pure model/key decision in `apps/web/src/lib/memory/retrieval-policy.ts`; turn context logs the specified message with story and turn IDs once when skipping, and otherwise retains retrieval error propagation. No embedding call means no usage row.
- Added helper table and turn tests, including key-present failure, zero policy, and empty query; ticked task 2.6 as directed.
- Post-publication memory generation is unchanged: `apps/web/src/lib/memory/generate.ts:90` calls embedding and lines 98?103 catch failures and return a failed memory outcome.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Regression before implementation | pass (expected failure reproduced) | 1 failed, 1 passed, 118 skipped; missing-key test threw `Error: embedding failed` from `buildTurnContext`. |
| Changed test files | pass | 2 files, 126 tests passed. |
| Full suite | pass | 170 files, 2166 tests passed. |
| `npm run typecheck` | pass | `tsc --noEmit`, exit 0. |
| `npx --no-install openspec validate claude-subscription-route` | pass | `Change 'claude-subscription-route' is valid`. |

## Failed or skipped
- No suitable existing owner/GM notice channel was found at the retrieval call site without changing the meaning of validation reports or expanding scope. The required message is a server warning, not visible in the Consistency page or turn record. A visible notice requires follow-up.
- The local deployment documentation item in task 2.6 was not changed because the handoff explicitly excluded docs; task 2.6 was checked as directed after the checks passed, but its documentation wording still needs completion.
- No network, model call, database command, build, dev server, branch, or commit was run, per handoff. Independent review is pending.
- An initial test-edit command used the wrong relative path and raised `FileNotFoundError`; its following test run skipped all 118 tests. A later no-query test initially failed with `moderation_pending` after modifying a moderated submission; its fixture fingerprint was corrected, and final checks above passed.

## Questions for the owner
- None. Manager should arrange a visible notice and the excluded documentation follow-up.

## Review
**Reviewer:** pending (different agent required).

## Next
Manager: hand off independent review and arrange the owner/GM-visible notice and local deployment documentation.
