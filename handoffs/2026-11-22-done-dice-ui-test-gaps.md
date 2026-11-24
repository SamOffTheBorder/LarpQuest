# Done note: dice UI test gaps

**By:** Codex, Builder lane  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-dice-ui-test-gaps.md`

## Result
Partly done: added the requested test coverage and demonstrated all four mutations; the reconcile action cannot return the requested pre-service refusal status without a production change.

## What was done
- Page mock renders and checks the engine audience list in order (`apps/web/src/app/stories/[storyId]/dice-settings-page.test.ts:49`).
- Pinned settings test rejects a resolution configuration input or textarea while retaining the audience control (`apps/web/src/app/stories/[storyId]/dice-settings.test.ts:34`).
- All four actions check rate-limit ordering and refusal; the three roll actions check membership ordering and `pre_refused`, while reconcile checks its actual `unknown` contract and absence of a membership read (`apps/web/src/app/stories/[storyId]/dice-actions.test.ts:33`).
- Tested the 30 role/status combinations and empty check catalog, including permission-dependent lists (`apps/web/src/app/stories/[storyId]/dice-panel-data.test.ts:6`).

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| Full suite, initial | fail | `Test Files 1 failed \| 158 passed (159); Tests 1 failed \| 2005 passed (2006)`. `src/lib/ai/validator-call.test.ts > pins the standard prompt and JSON schema`: snapshot mismatch in generated untrusted IDs. Concurrent validator work is outside scope. |
| Full suite, one rerun | pass | `Test Files 159 passed (159); Tests 2007 passed (2007)`, exit 0. |
| `npm run typecheck` | pass | `tsc --noEmit`, exit 0, no diagnostics. |
| Hard-code audience mutation | pass | Exit 1 as expected: `Test Files 1 failed (1); Tests 1 failed \| 4 passed (5)`; new audience test failed. Restored SHA-256 `e1a265ebe5c4d77736356166745d7a095234218444ddd8b250e46cde011dc925`, matched. |
| Pinned textarea mutation | pass | Exit 1 as expected: `Test Files 1 failed (1); Tests 1 failed \| 3 passed (4)`; pinned test failed. Restored SHA-256 `5b8acf7a74d71d7c690b18462c76de4dfcfa8b3a3fa0c282e5ac2d4149957abc`, matched. |
| Rate limit moved after membership | pass | Exit 1 as expected: `Test Files 1 failed (1); Tests 5 failed \| 14 passed (19)`; the new free, check and override ordering tests failed, as did two existing authorization cases. Restored SHA-256 `357895bee19a2e52618854addac783b8d3f126e8b95825141be2fbb8e705e602`, matched. |
| Player configured check mutation | pass | Exit 1 as expected: `Test Files 1 failed (1); Tests 1 failed \| 31 passed (32)`; player/open matrix case failed. Restored SHA-256 `0c967be66fbb5485da373f2fbf739f1639f497a90bda66861a727a3c3bfa4a2c`, matched. |

Mutations ran individually with `npm exec -- vitest run <test-file> --configLoader native --pool threads` from `apps/web`; each source file was restored byte for byte immediately afterward.

## Failed or skipped
- Reconcile returns `unknown` on rate-limit refusal and performs no membership read. The requested `pre_refused` status and ordering before a membership read cannot be asserted truthfully without changing production code, which the handoff forbids. Its service is confirmed uncalled upon refusal.
- The first mutation runner encountered Python `UnicodeDecodeError` capturing Vitest output and then a `TypeError`; the audience file was restored with a matching hash. A second runner stopped on a CRLF-sensitive assertion before changing the rate file; the corrected runner completed the remaining checks.
- Mounted form effects, refresh and remount behavior remain untested: Vitest uses Node/server rendering and no browser environment is installed. No dependencies, build, dev server or database commands were used. The narrow scope excludes a separate history-log edit.

## Questions for the owner
- Should the Manager scope a production contract change so reconciliation can return `pre_refused`, or accept its existing `unknown` response?

## Review
**Reviewer:** A different agent is required; review pending.

## Next
Manager: resolve the reconcile contract question and arrange independent review of these tests.
