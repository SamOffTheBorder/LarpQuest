# Handoff: review the gateway usage-recording fix (failure paths of embeddings and narration)

**From:** Manager  **To:** Reviewer (Codex on `gpt-6.1-sol`; a different model than the author, Codex on `gpt-6.1-terra`)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** bug fix against project constraint 8, review 1

## Goal
Decide whether every embedding and narration attempt now writes exactly one usage row with what the provider reported, on success and on every failure path, without changing what any caller receives and without changing budgets, retries or pricing. Money accounting is the subject: a double-counted row is as wrong as a missing one.

## Read first
- `handoffs/2026-11-22-builder-gateway-usage-on-failure.md` (five binding decisions) and `handoffs/2026-11-22-done-gateway-usage-on-failure.md`
- `handoffs/2026-11-22-done-model-tiers-6-1-docs-review.md` finding 2 and its re-review entry (the behaviour before this fix)
- `apps/web/src/lib/ai/gateway.ts` (embedding call, narration call, and `callStructured` for comparison), the seven new cases at the end of `gateway.test.ts`; `usage.ts`, `spend.ts`, `budget.ts`; the `usage_log` table definition under `supabase/migrations`
- Callers of the two changed calls (search for the embedding and narration functions' names under `apps/web/src`): what they do with a thrown error and with a partial narration result
- `CLAUDE.md` constraints 6 and 8

## Questions to answer
1. **Exactly one row per physical attempt.** For each path, state how many usage rows are written, with file and line: embedding success, transport rejection, non-2xx with and without readable usage, undecodable body, decoded body without a vector; narration success, request rejection, non-2xx with and without readable usage, missing body, body-read failure, timeout or abort midstream, other error midstream, a stream that ends without a usage event. Is there any path with two rows, or with none after the request was sent? Is there a path that records a row when no request was sent (admission or budget refusal before fetch must stay unrecorded)?
2. **What the row says.** Role and resolved model correct on every path; tokens and cost taken from the provider's body when present and zero otherwise; `succeeded` false on failures and unchanged on success. Is usage from an error body parsed defensively (a body that is JSON but has an unexpected shape, a non-numeric cost, a negative number)? Can a hostile or broken provider body make the recorder write a nonsensical or huge value that the budget then acts on, in a way that was not already possible on the success path?
3. **The original error wins.** On every changed path the caller receives the same error type and message as before the change (compare against the pre-existing tests and the code shape). If the recorder rejects on a failure path, the original error is still thrown: confirmed by a test? Is anything now awaited that could delay or hang the error (for example reading an error body that never ends: is there a bound or does it share the request's timeout)?
4. **Reading the error body.** The non-2xx path now reads the body to find usage. Before the change, was the body read too (for the error message)? If it is read twice, or the error message changed because the body is consumed, say so.
5. **Midstream.** The builder says timeout and abort already recorded usage and returned partial prose with `completed: false`, and other midstream errors now record and rethrow. Confirm both; confirm the partial-prose result is unchanged and that no path both records in the stream handler and again in a final block.
6. **Spend and budget.** Do the new failed rows count toward a story's spend the same way existing failed structured rows do? Is that the intended reading of constraint 8 (billed failures count)? Any change to when the budget guard is consulted?
7. **The structured path's recorder rejection** (builder's note: `callStructured` awaits its recorder without a catch, so a rejecting recorder can mask the original error). Confirm or refute with file and line, and say whether the real recorder can reject in practice. Report only: it is outside this job; mark it fix-now (separate job) or accept.
8. **Tests.** For each of the seven new tests: does it assert the row's contents, the call count of the recorder, and the caller's error? Which regressions would not be caught: a second row on the same attempt, a row written before fetch on a budget refusal, usage parsed from a success-shaped body only? Were existing tests left unchanged?
9. Anything in the change outside the brief's scope (a retry, a moved budget check, a changed message, a touched file other than `gateway.ts` and its test)?

## Scope
- **Do:** read; from `apps/web` run `npx vitest run src/lib/ai --configLoader native --pool threads`, the full suite `npm test -- --configLoader native --pool threads` and `npm run typecheck`. Write only the review note under `handoffs/`.
- **Known concurrent work, not part of this review:** builders are editing `src/lib/ai/validator-call.ts`, `roles.ts`, `src/lib/engine/validator.ts`, `dice.ts`, `chapters.ts`, the settings actions and the story page. A failure located only there is theirs: rerun once, then report it with its location.
- **Do not:** edit any source, doc, spec, migration or test; run database commands, builds, a dev server, model or network calls, git commands that change anything; read or print `.env.local` or `.env.development.local`.

## Return format
Write `handoffs/2026-11-22-done-gateway-usage-on-failure-review.md`: the path table of question 1; ranked findings with file and line and a root cause, each marked fix-now or owner-decision; real check output; what was run versus read; a one-line verdict: APPROVE or CHANGES NEEDED.

## If blocked
Say what you could not check and why. Do not guess.

## Gate
None.
