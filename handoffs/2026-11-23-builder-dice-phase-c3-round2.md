# Handoff: dice Phase C job C3, round 2: the verification the first round left out

**From:** Manager  **To:** Builder (the same Codex session that built C3)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `dice-roll-system` task 4.1, second half, round 2

## Goal
Your done note lists verification that is missing. Add it, as tests only. If a new test fails against your code, that is a finding: fix the code inside `gatekeeper.ts` only if the fix is within the first brief's nine decisions, and record the root cause; otherwise stop on that item and report it.

## Read first
- Your done note `handoffs/2026-11-22-done-dice-phase-c3-gatekeeper-adapters.md` ("Failed or skipped") and the first brief `handoffs/2026-11-22-builder-dice-phase-c3-gatekeeper-adapters.md` (unchanged, still binding)
- `apps/web/src/lib/ai/gateway.test.ts` (how `callStructured` is driven with a mocked `fetchImpl` and a recording usage recorder)

## Tests to add (in `apps/web/src/lib/engine/gatekeeper.test.ts`, or a second test file beside it if the existing mocks make the real-gateway cases impractical: say which)
1. **Real gateway retry, per action.** With the real `callStructured` (mock only the network fetch, the API key lookup and the database client): a check-enabled action whose model answers twice with a key outside its list. Assert: exactly two requests were sent; the second request's prompt contains the validation error text naming `check_key`; two usage rows were recorded with the Gatekeeper role; the result is the fallback verdict with `checkUnavailable` true and `check` null; the saved ruling's source is `fallback`.
2. **Real gateway, first answer invalid, second valid.** Same set-up; second answer carries a valid key and tier. Assert two requests, two usage rows, `check` equal to the request, `checkUnavailable` false.
3. **Two siblings with different non-empty catalogs in one batch.** Action A may use key X only, action B key Y only. A batch answer giving A the key Y is a schema failure (through the real gateway if practical: then it is retried once and falls to per-action calls with each action's own schema); a batch answer giving each its own key succeeds and each ruling carries its own `check`.
4. **All siblings settle, check enabled.** In a check-enabled batch that falls to per-action calls, one action's call fails with a transport error: assert every other action's ruling was persisted before the error is rethrown, and that no fallback verdict was written for the failed action.
5. **Reject without fields, and reject with fields.** Both give `check` null and `checkUnavailable` false; the saved verdict JSON holds what the model returned.
6. **Each new test must be able to fail.** For each of 1 to 5, make a temporary one-line break in `gatekeeper.ts` that the test should catch (for example: use the plain schema when check enabled; drop the per-action section from the batch prompt; return `checkUnavailable` false on fallback; let a `reject` yield a check), run the test, record the failing summary, and revert. After the last revert show `git diff --stat -- apps/web/src/lib/engine/gatekeeper.ts` and the file's SHA-256 before the first break and after the last revert: they must be equal.

## Scope
- **Do:** `apps/web/src/lib/engine/gatekeeper.test.ts` (or one new test file beside it); `gatekeeper.ts` only for a fix a new test proves necessary; append a `## Round 2` section to your done note.
- **Do not touch:** anything else. All limits of the first brief still apply (no network or model call, no database commands, no build, no new dependency, no git command that changes anything).
- Checks from `apps/web`: the Gatekeeper test file, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`.

## Return format
Append `## Round 2` to `handoffs/2026-11-22-done-dice-phase-c3-gatekeeper-adapters.md`: one line per test (what it drives for real and what is mocked), the break used and the failing summary for each, the two hashes, totals, and anything still not shown.

## If blocked
Stop on that item, finish the others, and write the question in the done note.

## Gate
None.
