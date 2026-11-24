# Handoff: small follow-ups from the two usage-logging reviews

**From:** Manager  **To:** Builder  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to the constraint 8 fixes (no OpenSpec task)

## Goal
Close the low findings two approving reviews left open: one small code fix in the gateway's number sanitiser, one small page fix, and tests. Nothing else changes.

## Read first
- `handoffs/2026-11-22-done-gateway-usage-on-failure-review.md`, the section "Re-review 1 (Claude Opus)": findings N1, T1, T2
- `handoffs/2026-11-22-done-unlogged-model-calls-review.md`: findings 1 and 3
- `apps/web/src/lib/ai/gateway.ts` (`normalizeUsage`, `recordFailedUsage`, about lines 121 to 149) and the "round 2 failure accounting" block near the end of `gateway.test.ts`; `apps/web/src/lib/engine/baseline.ts`, `baseline.test.ts`; `apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx`; `apps/web/src/lib/engine/membership.ts` (`InsufficientRoleError`)
- `apps/web/AGENTS.md` (Next.js 16)

## Manager decisions (binding)
1. **N1, cost strings.** A cost given as a string is accepted only when, after trimming, the whole string is a plain decimal number: digits, an optional fraction, an optional exponent (for example `0.04`, `12`, `1e-3`). Hexadecimal, binary and octal forms, a leading sign, `Infinity`, `NaN`, an empty or blank string and anything with other characters give zero. Numbers given as numbers are handled as today. Token counts unchanged.
2. **T1.** The sanitiser's table test covers, for cost on a success body and on an error body, for embedding and narration: `"0.04"`, `" 0.04 "`, `"1e-3"`, `"0.04abc"`, `"-1"`, `"+1"`, `"Infinity"`, `"NaN"`, `"0x10"`, `"0b11"`, `""`, `"   "`, `null`, `true`, an object, a negative number, `NaN` and infinity as numbers. The error-body cases assert the recorded row and the thrown error's type and message, not only that something was thrown.
3. **T2.** The bounded-wait and recorder-rejection tests assert the contents of the row passed to the recorder (role, model, tokens, cost, failed), not only the call count. Add one test each pinning that a success path (embedding, narration, structured) awaits the recorder directly (a recorder that resolves late delays the result; a recorder that rejects surfaces as it does today), and one pinning that the structured invalid-schema record is not routed through the bounded helper. These pin current behaviour: if any of them fails against the current code, stop and report instead of changing the code.
4. **Baseline budget guard asserted.** `baseline.test.ts` asserts that the narrator call receives the story's budget guard for the story and the acting user (today the guard is mocked and never checked).
5. **Baseline page.** A signed-in story member who is not the owner gets the page's not-found, exactly like a non-member, instead of the raw role error text. Only that error type is mapped; every other error renders as today. Test it at the page level in the style of the neighbouring page tests.
6. **Unchanged:** every other behaviour of the gateway, `usage.ts`, budgets, the baseline comparison itself.

## Scope
- **Do:** `apps/web/src/lib/ai/gateway.ts` (the cost-string rule only), `gateway.test.ts`; `apps/web/src/lib/engine/baseline.test.ts`; `apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx` and a new page test next to it; the done note.
- **Do not touch:** `baseline.ts`, `usage.ts`, `spend.ts`, `budget.ts`, `media-gateway.ts`, `validator*.ts`, `turns.ts`, anything dice, migrations, docs, `package.json`, any `.env*` file.
- Checks from `apps/web`: full suite and `npm run typecheck` (Codex in its sandbox: `npm test -- --configLoader native --pool threads`). No network or model call, no database commands, no build, no dev server, no new dependency, no git branch or commit steps.

## Acceptance checks
- [ ] The `"0x10"` case fails before the fix (show once) and passes after; the full table passes.
- [ ] The page test fails before the page change (show once) and passes after.
- [ ] Full suite green, typecheck exit 0 (paste totals).

## Return format
Write `handoffs/2026-11-22-done-usage-followups.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
