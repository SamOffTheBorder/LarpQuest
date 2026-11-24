# Handoff: review the added dice UI tests (tests only)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** follow-up to `dice-roll-system` tasks 3.1, 3.2 and 3.4, review 1

## Goal
Decide whether the four groups of tests added by this job really pin the behaviour they claim, and whether the job changed anything other than test files. Short review.

## Read first
- `handoffs/2026-11-22-builder-dice-ui-test-gaps.md` and `handoffs/2026-11-22-done-dice-ui-test-gaps.md`
- Under `apps/web/src/app/stories/[storyId]`: `dice-settings-page.test.ts`, `dice-settings.test.ts`, `dice-actions.test.ts`, `dice-panel-data.test.ts`, and the production files they exercise (`settings/page.tsx`, `dice-settings.tsx`, `dice-actions.ts`, `dice-panel-data.ts`)

## Manager decision on the builder's question
The reconcile action returning `unknown` (not a pre-service refusal) when the rate limiter refuses is correct and stays: its accepted contract has three results (found, missing, unknown), and `unknown` keeps the pending request, which is the safe outcome. The brief was wrong to ask for a pre-service refusal status there. The test should pin `unknown`, no dice read and no membership read on refusal, which the builder says it does.

## Questions to answer
1. Did the job touch any non-test file (compare the four production files against what the tests expect; the builder restored each after a deliberate break and gives hashes: confirm the files are in their correct state, for example by checking that the accepted behaviours are present: rate limit before membership in all three roll actions, the audience list taken from the engine export in the page, no configuration input when pinned, a player cannot run a configured check)?
2. For each of the four items: does the new test fail for the regression it names, and does it assert behaviour, not implementation detail that would break on a harmless refactor? Are the call-order assertions sound (real order of invocation, not order of mock declaration)?
3. The permission matrix: are all 30 role and status combinations asserted against expectations written in the test, or computed by a copy of the production logic (which would prove nothing)? Do the expectations match the accepted rules: free roll for owner, GM and player on an open turn; configured check for owner and GM on an open turn with a non-empty catalog; override for owner and GM on an open or failed turn; nothing for a spectator or a non-member?
4. Anything the tests now pin that is wrong or that would block planned work (the chapter roll log job and dice Phase C)?
5. What remains untested, stated plainly.

## Scope
- **Do:** read; from `apps/web` run `npx vitest run "src/app/stories/[storyId]" --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work:** builders are editing `src/lib/ai/gateway.ts` and its test, `src/lib/engine/baseline.ts`, `src/app/stories/new/guided-actions.ts`. A failure located only there is theirs: rerun once, then report it.
- **Do not:** edit any file other than your note; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-dice-ui-test-gaps-review.md`: findings with file and line, each marked fix-now or accept; real check output; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why.

## Gate
None.
