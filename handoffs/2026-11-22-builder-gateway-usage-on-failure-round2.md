# Handoff: gateway usage on failure, round 2: fixes from review 1

**From:** Manager  **To:** Builder (Codex, the author of round 1)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** bug fix against project constraint 8, round 2

## Goal
Close the four findings of `handoffs/2026-11-22-done-gateway-usage-on-failure-review.md` (verdict CHANGES NEEDED) and the unvalidated-number weakness it describes under "Row contents and defensive parsing". Read the review first. It found the round 1 paths correct as far as they went: no double row, same errors, no second body read, budgets unchanged.

## Manager decisions (binding)
1. **Finding 1, decoded null or non-object embedding body.** Everything that inspects the decoded embedding response is inside the attempt's accounting boundary: a 200 response whose JSON is `null`, a number, a string or an array records one failed row (usage from the body when it is an object that carries it, otherwise zero) and the caller receives the same error as today (the same TypeError for `null`: do not change what is thrown). No path records twice.
2. **Finding 2, a recorder that never settles.** One small helper is the only way a failed attempt is recorded anywhere in `gateway.ts`. It (a) catches a recorder rejection, (b) waits for the recorder at most a fixed bound (one named constant, 2,000 ms) and then lets the caller's original error go, leaving the write to finish on its own with its rejection handled so it can never surface as an unhandled rejection, and (c) clears its timer. Success paths keep awaiting the recorder as they do today.
3. **Finding 3, usage in the same stream event as a failing chunk callback.** Capture an event's usage before awaiting the consumer's callback for that event, so a callback that throws cannot lose the usage the event reported. What the caller receives is unchanged.
4. **Finding 4, the structured call's failure path** (this replaces the reviewer's suggestion to route it separately: it is the same file and the same helper, and you are the only job in it). Where `callStructured` records a failed attempt immediately before throwing the provider's error (about lines 555 to 559), use the helper of decision 2, so a rejecting or hanging recorder cannot replace or delay that error. Do not change the recording of an attempt that returned an invalid schema and is about to be retried (about line 574): there a recorder failure still stops the call, as today. Say so in the done note.
5. **Reported numbers are sanitised in one place** (the existing usage normaliser, used by every path including embedding success, which today reads the fields directly: route it through the normaliser). Token counts: a finite number of zero or more is kept, rounded down to an integer; anything else is zero. Cost: a finite number of zero or more is kept; a string that parses completely to such a number is accepted as that number (a provider that sends `"0.04"` must not start recording zero); anything else, including a negative number, `NaN`, infinity, an object or an empty string, is zero. No upper bound is invented. Usage is read only from the top-level `usage` field, as today.
6. **Unchanged:** role and model on every row, budgets, retries, pricing, the missing-cost rule (no cost reported records zero), what is recorded before a request is sent (nothing), every error type and message, every other call path, `usage.ts`.

## Scope
- **Do:** `apps/web/src/lib/ai/gateway.ts`, `gateway.test.ts`; the done note.
- **Do not touch:** `usage.ts`, `media-gateway.ts`, `spend.ts`, `budget.ts`, `roles.ts`, `validator-call.ts` and `lib/engine/validator.ts` (another builder is mid-edit there; typecheck errors located only in those two files are that job's: rerun once, then report), `lib/engine/baseline.ts` and `app/stories/new/guided-actions.ts` (a separate job is fixing their missing usage rows), migrations, docs, `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` and `npm run typecheck`. No network or provider call, no database commands, no registry access, no build, no dev server, no git branch or commit steps.

## Acceptance checks
- [ ] New tests, each failing before its fix (show the failing summary once for the set): a 200 embedding body of `null` records one failed row and throws the same TypeError; a recorder that never settles does not hold back the original error on an embedding transport failure, a narration transport failure, an ordinary midstream error and a structured provider failure (fake timers; the error arrives when the bound elapses, and no unhandled rejection occurs when the recorder later rejects); a rejecting recorder does not mask the provider error in `callStructured`; a stream event carrying both content and usage whose callback throws records that event's usage; a recorder rejection on the narration transport, narration HTTP and midstream paths leaves the original error (the review notes only the embedding case was tested).
- [ ] Sanitiser table test: negative, `NaN`, infinite, non-numeric string, numeric string, fractional token count, object and missing values, for tokens and cost, on a success body and on an error body, for both embedding and narration.
- [ ] A fetch-count assertion in the failure tests (exactly one request per attempt: no accidental retry).
- [ ] Round 1's seven tests and all earlier gateway tests still pass unchanged; full suite and typecheck (paste totals; a typecheck failure only in the validator files is reported, not fixed).

## Return format
Append a "Round 2" section to `handoffs/2026-11-22-done-gateway-usage-on-failure.md`: per finding what changed with file and line, the helper's exact behaviour, real check output, anything not done as decided.

## If blocked
Stop only for something that would change what a caller receives or needs a file outside the scope; then write the question in the done note.

## Gate
None.
