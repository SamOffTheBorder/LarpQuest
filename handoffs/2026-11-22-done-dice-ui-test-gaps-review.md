# Review: dice UI test gaps

**By:** Reviewer (Claude Sonnet 5.5, read-only)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-dice-ui-test-gaps.md`

## Findings
1. **Production files unchanged: accept.** SHA-256 of `dice-actions.ts`, `dice-panel-data.ts`, `dice-settings.tsx` and `settings/page.tsx` equals each hash the builder gave after restoring. Read from the code: rate limit precedes `holdsRole` in `run` (`dice-actions.ts:25-27`, all three roll kinds); reconcile limits then reads (`:63-64`); `audiences={[...DICE_HIDDEN_AUDIENCES]}` from the engine export (`settings/page.tsx:33`); pinned branch renders only a `<pre>` (`dice-settings.tsx:30-35`); `canCheck = open && gm && checks.length > 0` (`dice-panel-data.ts:20`).
2. **Audience test: accept.** `dice-settings-page.test.ts:49-54` asserts the engine list reaches the form in order through a mock that serialises its props. A hard-coded list differing from `['first','second']` fails. It depends on the mock's JSON output, which is incidental but stable.
3. **Pinned test: accept.** `dice-settings.test.ts:34-41` rejects any textarea or input named `resolutionConfig` and still requires the audience control. The regex matches tag and attribute, not class names or ordering.
4. **Call order: accept.** `dice-actions.test.ts:38-53` uses `invocationCallOrder` (real call order). Limit before membership and before service holds for free, check and override. Reconcile pins `unknown`, no membership read and no dice read on refusal, as the Manager decided. The check is weak for reconcile only in that its catch-all would also give `unknown` for any throw. That is acceptable.
5. **Matrix: accept (low).** `dice-panel-data.test.ts:6-19` covers all 30 role and status combinations. The expectations are written in the test (lines 9-12), not imported, and match the accepted rules. They are the same boolean expressions as production, so a shared misreading of the rules would pass. A literal table would be stronger, but a regression such as the builder's player-check mutation still fails. Non-blocking.
6. **Planned work: accept.** Nothing here blocks the chapter roll log or Phase C. The panel test passes no `members` and relies on the default, so it still holds after the member-name change.

## Checks (from `apps/web`)
| Check | Result |
|---|---|
| `npx vitest run "src/app/stories/[storyId]"` | 24 files, 171 tests passed |
| `npm test` | 162 files, 2044 tests passed |
| `npm run typecheck` | exit 0, no diagnostics |

No temporary breaks were made; sensitivity was judged by reading.

## Untested
- Mounted form behaviour: `router.refresh` effects, `useActionState` pending and message states, and remount (no DOM environment).
- Real rate-limiter and membership behaviour, and the dice service itself (all mocked).
- The `ok` and `conflict` messages of reconcile beyond found, missing and unknown; reconcile when the story or request ID is not a UUID.
- The empty-catalog case for owners (only GM is tested).
- Panel entity filtering with `controlledBy: null`.

**Verdict: APPROVE**
