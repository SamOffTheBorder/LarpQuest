# Handoff: review the usage follow-ups (cost strings, baseline page, tests)

**From:** Manager  **To:** Reviewer (a different model than the author, Codex Terra)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to the constraint 8 fixes, review 1

## Goal
Decide whether two small code changes are right and do nothing else, and whether the added tests pin what they claim. Read only: you write one review note and change nothing else.

## Read first
- `handoffs/2026-11-22-builder-usage-followups.md` (six binding decisions) and `handoffs/2026-11-22-done-usage-followups.md`
- `apps/web/src/lib/ai/gateway.ts` (`normalizeUsage`, `recordFailedUsage`, about lines 121 to 150) and the new tests in `gateway.test.ts`; `apps/web/src/lib/engine/baseline.test.ts`; `apps/web/src/app/stories/[storyId]/baseline/[turnNumber]/page.tsx` and the new `page.test.ts` beside it; `apps/web/src/lib/engine/membership.ts` (`InsufficientRoleError`)
- `handoffs/2026-11-22-done-gateway-usage-on-failure-review.md` ("Re-review 1": N1, T1, T2) and `handoffs/2026-11-22-done-unlogged-model-calls-review.md` (findings 1 and 3)
- `apps/web/AGENTS.md` (this is Next.js 16: `notFound`, async `params`)

## Questions to answer
1. **Cost strings.** State the exact accepted grammar from the code. For each of: `"0.04"`, `" 0.04 "`, `"1e-3"`, `"1E3"`, `".5"`, `"5."`, `"0.04abc"`, `"-1"`, `"+1"`, `"Infinity"`, `"NaN"`, `"0x10"`, `"0b11"`, `"0o7"`, `""`, `"   "`, `"1e999"`, `"1_000"`, `"１２"` (full-width digits), a 10,000-digit string: accepted as what number, or zero? Is each right under decision 1 ("digits, an optional fraction, an optional exponent")? Any regular expression with catastrophic backtracking on a long hostile string? Are numbers given as numbers and token counts handled exactly as before (compare with `git diff`)?
2. **Nothing else changed in `gateway.ts`.** Read the whole diff of that file since the accepted state (SHA-256 of the accepted file was `5f267866f44eb7cdc796fd83781fb5e8b67cdb8df1d98b79f093c41fc60a2306`; `git diff` shows changes since HEAD, which include earlier accepted work, so judge by reading the cost-string code and the done note, and say what you could and could not establish).
3. **Baseline page.** Only `InsufficientRoleError` maps to not-found; every other error renders as before; a non-member still gets not-found; the owner still sees the page. Is the error caught at the right place (could it swallow an `InsufficientRoleError` thrown by something other than the role check)? Does `notFound()` inside a `try` get caught by a later `catch` in the same function (it throws a control-flow error in Next.js)?
4. **Tests.** T1: are all the listed values covered for cost on a success body and an error body, for embedding and narration, with the recorded row and the error's type and message asserted? The builder notes that JSON cannot carry `NaN` or infinity, so those cases use null in JSON bodies: is every listed value still exercised somewhere real? T2: do the bounded-wait and rejection tests assert row contents; do the three "success path awaits the recorder directly" tests and the "invalid-schema record is not routed through the bounded helper" test fail if the behaviour changed (say how you checked: reasoning, or a temporary local edit that you then reverted: if you edit, prove the file is byte-identical after with a hash)? Baseline: is the budget guard's story and user asserted?
5. Anything outside the brief's scope touched?

## Scope
- **Do:** read; read-only git; from `apps/web`: the three test files and the full suite with `npm test -- --configLoader native --pool threads`, and `npm run typecheck`. Throwaway probe scripts outside the repository are fine. Write only the review note.
- **Do not:** leave any source or test file changed; run database commands, builds, a dev server, model or network calls, git commands that change anything. Other agents are editing `gatekeeper.ts`, `context.ts`, `rule-engine.ts` review aside, and docs.

## Return format
Write `handoffs/2026-11-23-done-usage-followups-review.md`: the cost-string table; ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
