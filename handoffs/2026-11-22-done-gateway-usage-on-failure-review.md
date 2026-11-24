# Done note: gateway usage on failure review

**By:** Codex, Reviewer (GPT-6.2)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-reviewer-gateway-usage-on-failure.md`

## Result

Done: independent review completed; **CHANGES NEEDED** for remaining failure-accounting gaps and unbounded error delay. Typecheck remains failing in concurrently edited validator code.

## What was done

What this change does: embedding transport/decode failures and narration request/ordinary stream failures now attempt to record usage before throwing. HTTP failures now retain readable top-level provider usage. No source was changed by this review.

Read the Builder handoff and done note, earlier documentation review including its re-review, project/shared rules, relevant build-plan usage/spend sections, gateway implementation and tests, media accounting pattern, recorder, spend guard, budget policy, migrations, and all direct embedding/narration callers. Applied the ponytail-review skill. No graph exists at `graphify-out/graph.json`; did not create one because this handoff permits writing only this note. The handoff also takes precedence over template instructions to append a log or add a separate claim/status entry; completion is recorded here only.

Ran the three requested checks and one rerun each of checks failing in concurrent-work files. Also ran small in-memory Node probes: TypeScript transpilation of the actual gateway with injected fake dependencies, native Response/ReadableStream, and a collecting recorder. These probes wrote no files, used no network/database, and are additional evidence rather than repository regression tests.

## Review

**Reviewer:** Codex, independent of the Builder identified in the handoff as Codex on gpt-6.1-terra. The dispatched brief requested gpt-6.1-sol; this session identifies as GPT-6.2, so it is not represented here as the requested Sol model.

### Ranked findings

1. **P1 — fix-now: a decoded null embedding response still escapes without accounting.** `apps/web/src/lib/ai/gateway.ts:676`, `:683`. A 200 response containing JSON `null` decodes successfully, leaves the accounting try block, and then throws on `payload.data`. The physical request has no recorder call. Root cause: the new failure boundary covers fetch/JSON decoding but ends before inspecting the decoded result. Probe output: `null embedding: TypeError Cannot read properties of null (reading 'data') records=0`. This was already possible before the patch, but violates the brief's explicit every-path acceptance condition. Include post-decode inspection in the attempt boundary while preserving the original TypeError and avoiding a second record on already-accounted paths. Add a regression case; changing `payload.data` to optional access alone would change the original error and needs care.

2. **P2 — fix-now: awaiting a failed attempt's recorder can withhold the original error indefinitely.** `apps/web/src/lib/ai/gateway.ts:679`, `:833`, `:848`, `:950`. Rejections are caught correctly, but a recorder promise that never settles prevents the following rethrow. This newly delays embedding/narration transport errors and ordinary stream errors that previously propagated immediately. Root cause: a catch protects only rejection, not latency or a pending promise; there is no accounting deadline in these paths. Probe: a rejected fake fetch plus a never-settling recorder produced `pending recorder: still pending after 40ms records=1`; the promise has no later completion mechanism. `usage.ts:22` awaits a database insert without an explicit deadline here, independently of the provider's abort signal. Resolve with a bounded/nonblocking accounting strategy consistent with Manager decision 3; do not silently claim that catching recorder rejection proves errors cannot be delayed. The existing database insert is best effort, so exact durable delivery is already not guaranteed.

3. **P2 — fix-now: a chunk callback failure loses readable usage from that same event.** `apps/web/src/lib/ai/gateway.ts:885`, `:888`, `:950`. A legal SSE event containing both `choices[0].delta.content` and `usage` is parsed, then `onChunk` throws before `usage` is assigned. The newly added catch writes zero (or the previous event's usage) although the failing event reports billed usage. Root cause: billing capture follows an awaited consumer callback. Probe using one event with 9 prompt tokens, 2 completion tokens, cost 0.04 and a throwing callback returned the same original error but recorded `promptTokens:0, completionTokens:0, costUsd:0, succeeded:false`. Capture the event's usage before awaiting its consumer, preserving callback/partial-prose behavior; test a combined event. Previously this ordinary error wrote no row; the patch improves that but still does not record what is readable.

4. **P2 — fix-now, separate job/report only: structured accounting can mask the original provider error.** `apps/web/src/lib/ai/gateway.ts:555`, `:559` (also schema-failure recording at `:574`). Confirmed the Builder's report: a rejecting recorder exits before `throw cause`. In-memory probe output: `structured original masked: true caller error: recorder failed`. Root cause: an unguarded recorder await in the failure path. The real recorder only swallows *returned* insert errors (`apps/web/src/lib/ai/usage.ts:34`); client creation at `:20` or a thrown/rejected insert at `:22` can still reject. Route this separately, without expanding this Builder's scope; it is not introduced by the embedding/narration patch.

### Requested path table

Counts below mean **calls to `usage.record` per physical attempt**, assuming it settles. A recorded call is not proof of a durable SQL row: the real recorder logs returned insert errors, and `nullUsageRecorder` intentionally writes nothing. All embedding entries declare `embedder` and `resolved.model`; all narration entries declare `narrator` and the selected request model, with the existing resolved/provider fallback flags. No provider substitution is added.

| Path | Recorder calls / values / caller behavior | Gateway lines |
|---|---|---|
| Embedding success, ordinary decoded object/vector | 1; provider prompt tokens/cost, completion 0, succeeded true; returns original vector/result | 683–706 |
| Embedding transport rejection | 1; zeros, false; rethrows same error if recorder settles | 663, 677–681 |
| Embedding non-2xx with readable usage | 1; normalized top-level usage including completion tokens and cost, false; same EmbeddingError including status/body | 671–681 |
| Embedding non-2xx without readable usage | 1; zeros, false; same EmbeddingError | 672–681 |
| Embedding undecodable body / JSON-read rejection | 1; zeros, false; same decoding/read error | 676–681 |
| Embedding decoded object without vector | 1; provider prompt tokens/cost, completion 0, false; same no-vector EmbeddingError | 683–693 |
| Embedding decoded JSON null | **0**; TypeError after successful decode; finding 1 | 676, 683 |
| Narration success | 1; last observed usage or zeros, succeeded true when terminal completion observed; same prose/result | 888–889, 964–983 |
| Narration request rejection after fetch invocation | 1; zeros, false; same error (including existing request-timeout conversion) if recorder settles | 813–836, 385–391 |
| Narration non-2xx with readable usage | 1; normalized top-level usage/cost, false; same errorForProviderResponse result | 840–850 |
| Narration non-2xx without readable usage | 1; zeros, false; same provider error | 840–850 |
| Narration missing body | 1; zeros, false; same provider error, no body read | 840–850 |
| Narration HTTP error-body read failure | 1; zeros, false; original body-read error, as before (previously no row) | 843–850 |
| Narration successful-body read failure, ordinary error | 1; last observed usage/zeros, false; same error; finally releases reader | 914, 944–962 |
| Narration timeout/abort midstream before terminal completion | 1; known usage/zeros, false; same partial prose with completed false and timeout/interruption reason | 944–983 |
| Narration other midstream error, including callback error | 1; last assigned usage/zeros, false; original error; same-event usage can be lost (finding 3) | 885–889, 948–952 |
| Narration ends without a usage event | 1; zeros; succeeded follows existing terminal-completion flag; partial/complete result unchanged | 861–862, 964–983 |
| Budget refusal, either function | 0; no fetch, same budget exception | 655, 805 |
| Narration admission/endpoint/config refusal before fetch | 0; submitted remains false, same original error | 329–334, 810–836 |

Embedding still does not invoke the evaluation-only `beforeAttempt` hook; this is unchanged. There is no new double-record path in the normal control flow: every failed branch rethrows before success/final recording. Ordinary stream errors record at 950 and throw; `finally` only releases the lock, so 966 is not reached. Existing abort/timeout branches continue to 966. The table's interruption claim assumes no earlier terminal marker: the existing code does not reset `completed` if an abort happens after a terminal marker. That behavior predates this fix.

### Row contents and defensive parsing

Role/model resolution, fallback flags, budgets, retries and missing-cost defaults are unchanged in the scoped embedding/narration hunks. HTTP error parsing reads `JSON.parse(body)?.usage` and uses `normalizeUsage` at 121–130; ordinary JSON without that field, null root, or non-JSON error text safely yields zeros. It handles top-level usage even when the response contains only an error and usage, without `choices`/`data`. It does **not** validate numeric types, sign, finiteness, token integer ranges or cost bounds. For example, the read-only probe returned a failed embedding record containing `promptTokens:-7, costUsd:-1` from a 400 body. A string cost is passed through too. Large values can overflow database `int`/`numeric(10,6)` and cause a logged insert failure; negative costs can be stored and reduce spend; a large in-range positive cost can exhaust caps. The table definition has no nonnegative checks (`supabase/migrations/20260812000006_api_keys_and_usage.sql:26–40`).

This broadens the statuses whose usage is trusted, but does not introduce a capability absent from success paths: embedding success already trusts these fields at 685–686 and narration success uses the same normalizer. Treat numeric validation as a separate existing weakness, not an unexplained regression or a reason to invent pricing in this job. Usage nested only under `error.usage` is not read; the gateway contract and new tests cover top-level usage, not arbitrary provider-specific envelopes.

### Error identity, body reads and callers

The changed failure catches rethrow the original error object. HTTP embedding still creates the same EmbeddingError message with the full body; narration still calls the same typed-error helper (ModelUnavailableError, ProviderCreditError, ProviderRateLimitError or generic provider/status error). Both non-2xx paths **already read response.text() before this patch** to construct those errors. They now parse that same string once; there is no second read, no consumed-body change, and no newly awaited body read. Narration's native fetch body shares the existing AbortSignal.timeout supplied at 340, covering error-body reads too. Embedding has no abort signal/deadline at 663–670, so an endless embedding error body was already unbounded. Synthetic fetch implementations need not honor signals. Finding 2 is the new recorder wait, independent of those existing body reads.

Recorder rejection protection is tested only for embedding transport failure at `gateway.test.ts:947–950`; analogous narration catches are confirmed by reading, not dedicated rejection tests. Existing timeout/abort partial-result code is unchanged. Memory generation (`memory/generate.ts:91–105`) and arc compaction (`memory/arc-compaction.ts:99–110`) convert embedding failures into failed outcomes; retrieval (`memory/retrieval.ts:46`) propagates them. Turn generation (`engine/turns.ts:794`, `:827`, `:968–970`) rejects incomplete/empty prose and preserves streamed partial text via markTurnFailed. Chapter revision (`engine/chapter-revision.ts:180–219`) wraps thrown failures and rejects partial results before editing a chapter. Baseline comparison (`engine/baseline.ts:118–148`) deliberately injects nullUsageRecorder and returns prose without checking completed; these are pre-existing caller exceptions, not fixed or authorized by this patch. Thus the gateway cannot promise a literal database row for every application call even after its own boundary gaps are fixed.

### Spend/budget and scope

`spend_to_date` sums cost_usd without filtering succeeded (`supabase/migrations/20260824000003_spend_caps.sql:60–69`). New billed failed rows therefore count exactly as existing structured failures. That matches constraint 8 and the migration's explicit comment about billed failures. `spend.ts:40–65` consults that aggregate; `budget.ts:42–64` checks story then user caps against recorded spend. The two reviewed functions still check once before requesting; no reservation, retry, price estimate, or moved guard was introduced by their hunks.

The whole working-tree Git diff is **not solely this fix**. It also contains earlier structured accounting/per-attempt budget checks, evaluation admission/routing fields, and Ollama test changes. The earlier documentation review already describes the structured changes as its baseline, and the Builder reports its contribution as the embedding/narration hunks plus seven appended cases. Those hunks match its scope. There is no isolated patch/commit in the brief to prove authorship of every working-tree edit, so I do not attribute the other hunks to this Builder. The seven cases are appended at 927; no existing case is rewritten by that appended block. The earlier Ollama case at 525 is changed relative to Git HEAD, so “all existing tests unchanged” is verified only for the scoped appended fix, not the entire accumulated branch diff.

### Seven new tests

| Case | Row contents / exactly one recorder call | Caller error assertions |
|---|---|---|
| Embedding transport (931) | Exact one-element array: role, model, tokens, cost, failure and fallback flag | Same original object |
| Embedding invalid JSON (931) | Same, zero usage | SyntaxError class only; not exact message/identity |
| Embedding HTTP (931) | Same, billed 9/2/0.04 | Expected full message; does not separately assert EmbeddingError class |
| Narration transport (940) | Same, zero usage | Same original object |
| Narration HTTP (940) | Same, billed 9/2/0.04 | Expected message; not exact generic Error class |
| Recorder rejection (947) | Explicit called-once assertion; no row-argument assertion | Same original embedding transport error |
| Ordinary midstream error (952) | Exact one-element array with earlier event's 9/2/0.04 | Same original object |

The six collecting-recorder cases would catch an additional recorder call on their own paths; the rejecting-recorder case asserts count explicitly. They do not assert fetch count, so they would not independently detect every accidental retry. Existing budget tests at 896–923 assert no fetch and no record for narration/embedding budget refusal. The structured admission test does not prove narration admission behavior. Error-body tests use a success-shaped top-level usage field, with no choices/data, so they do catch a parser requiring those success fields, but do not exercise alternate nested usage shapes, malformed numbers, no-readable-usage bodies, null embedding success bodies, narration error-body read failures, actual DOMException timeout/abort, or same-event callback failure. Existing “partial stream” test simulates clean EOF rather than a throwing abort. Success tests often inspect only calls[0], so not all success-path double-record regressions are covered.

## Checks

All commands below ran from `apps/web`. No builds, provider calls, database commands or dev servers ran.

| Check | Result | Real output |
|---|---|---|
| `npx vitest run src/lib/ai --configLoader native --pool threads` | PASS, exit 0 | `Test Files  12 passed (12)` / `Tests  272 passed (272)` / `Duration  3.39s` |
| `npm test -- --configLoader native --pool threads`, initial | FAIL, exit 1, concurrent dice file | `FAIL src/lib/engine/dice.test.ts` / `Invalid client environment configuration:` / `NEXT_PUBLIC_SITE_URL: Invalid input: expected string, received undefined` / same diagnostic for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`; stack env.ts:115, gateway.ts:14, universes.ts:6. `Test Files  1 failed | 156 passed (157)` / `Tests  1899 passed (1899)` |
| Full suite, required one rerun | PASS, exit 0 | `Test Files  158 passed (158)` / `Tests  1957 passed (1957)` / `Duration  4.79s` |
| `npm run typecheck`, initial | FAIL, exit 1 | `src/lib/engine/validator.ts(75,5): error TS2353: Object literal may only specify known properties, and 'entityIds' does not exist in type 'RunValidatorCallArgs'.` |
| Typecheck, required one rerun | FAIL, exit 1, concurrent validator file | `src/lib/ai/validator-call.ts(198,9): error TS2375` assigning the two alternative Zod object schemas to the violations ZodType with exactOptionalPropertyTypes; final diagnostic: `Property 'description' is missing in type` the reason_code/entity_id/capability_id/detail output `but required in type` the legacy description output. No gateway diagnostic. |
| In-memory fake-dependency probes | Confirmed findings, exit 0 | null payload: 0 records; negative usage passed through; never-settling recorder delays error; callback loses same-event billing; structured recorder rejection masks provider error. Actual outputs quoted above. |

The Builder's seven-before-fix failures were read in its done note, not independently rerun against a rewritten source snapshot. This review leaves source untouched. Tests changed count during concurrent work; the final full-suite result is reported as observed, not as an isolated patch baseline.

## Failed or skipped

- Typecheck did not pass after the allowed rerun; both diagnostics are in the handoff's named concurrent validator scope. Initial full-suite dice failure cleared on its single rerun.
- No paid/model/network/database calls, secret environment-file reads, builds, dev servers, source/test/doc/spec changes, deletion, branch operations, commits, task/status edits or project-log append. Only this review note was written. Some large inspection outputs were truncated; relevant gateway/accounting/caller portions were read again with narrower selections. No required substantive check is inferred from truncated output.
- The requested reviewer model name could not be selected from within this dispatched session; actual session identity is stated above.

## Questions for the owner

None required. Manager can route the scoped fixes and the separately requested structured-recorder job. Existing missing-cost policy remains unchanged.

## Next

Manager: hand off findings 1–3 with targeted regressions, route finding 4 separately, and request independent re-review. Reconcile docs after the accepted implementation and rerun typecheck after concurrent validator work stabilizes. No approval or gate is cleared by this review.

**Verdict: CHANGES NEEDED.**

## Re-review 1 (Claude Opus)

Reviewer: Claude Opus (independent of the Codex author and the Sonnet finisher). Scope: embedding, narration, `recordFailedUsage`, `normalizeUsage` and structured-failure hunks of `apps/web/src/lib/ai/gateway.ts`, plus the round 1 and round 2 test blocks in `gateway.test.ts`. Earlier non-builder hunks in the same diff (`beforeAttempt`/`strictRouting`, `postChatCompletionOnce` ~350, provider `allow_fallbacks` 393/396, per-attempt structured budget at 526) were noted but not judged.

### Earlier findings

| # | Finding | Status | Reason (gateway.ts) |
|---|---|---|---|
| 1 (P1) | Null/odd decoded embedding body escapes accounting | CLOSED | Vector inspection (`payload.data?.[0]?.embedding`, 696-699) is now inside the try that starts before fetch; the catch at 701-704 records once and rethrows. A null body still throws the same native TypeError. |
| 2 (P2) | Unbounded recorder wait on failure paths | CLOSED | `recordFailedUsage` (137-149) races the write against a `FAILED_USAGE_WAIT_MS = 2_000` timer, swallows rejection, clears the timer in `finally`. Used on every failure path: 573, 702, 834, 847, 947, 972. |
| 3 (P2) | Callback throw loses same-event usage | CLOSED | `usage` is assigned at 880-882, before `await args.onChunk` at 887. |
| 4 (P2) | Structured recorder rejection masks provider error | CLOSED | Catch at 571-578 uses the helper, then throws the original cause. The invalid-schema record at 592-600 stays a direct await, per decision 4. |
| W | Unvalidated provider numbers | CLOSED (with notes N1, N4) | `normalizeUsage` (121-135) is used on embedding success/error, narration HTTP error and stream usage, and structured error/success. |

### Path table

"Rec" = recorder calls. "Sub" = a request was sent (`submitted`).

| Path | Sub | Rec | Values | Caller receives |
|---|---|---|---|---|
| Any: budget/`beforeAttempt` refusal | no | 0 | n/a | budget/admission error |
| Embedding transport throw | yes | 1 (helper) | zeros, succeeded false | original error |
| Embedding non-2xx | yes | 1 (helper) | normalised body usage | `EmbeddingError` with status and body (body read once) |
| Embedding `json()` throws / null / non-object / no vector | yes | 1 (helper) | normalised or zeros | original TypeError / `EmbeddingError` |
| Embedding success | yes | 1 (direct await, 706) | normalised, succeeded true | vector; a recorder rejection propagates (as HEAD) |
| Narration transport throw | yes | 1 (helper, 834) | zeros, `resolved.model` | original error |
| Narration non-2xx or 200-null-body | yes | 1 (helper, 847) | normalised body usage (no read if body null) | `errorForProviderResponse` / generic `(200)` error, same as HEAD |
| Narration midstream ordinary error, incl. callback throw | yes | 1 (helper, 947) | last captured usage | original error |
| Narration timeout/abort midstream | yes | 1 (helper, 972) | captured usage, succeeded false | partial result |
| Narration completed | yes | 1 (direct await, 970) | stream usage, succeeded true | result; a recorder rejection propagates |
| Structured transport / non-2xx / `json()` throw | yes, per attempt | 1 per attempt (helper, 573) | normalised or zeros | original cause |
| Structured invalid schema | yes | 1 (direct, 592) | provider usage | schema error after retry; a recorder rejection propagates (decision 4) |
| Structured success | yes | 1 (direct, 622) | normalised | parsed output |

No path records twice, none records zero after a request was sent, and none records when no request was sent.

### Helper (`recordFailedUsage`, 137-149)

- Catches synchronous throws (`Promise.resolve().then(...)`) and rejections (`.catch(() => {})`). Waits at most `FAILED_USAGE_WAIT_MS`. Clears its timer in `finally`. A late rejection after the bound is already caught, so it is not unhandled; the bound test confirms this with a late `rejectWrite`.
- It cannot delay a success path: completed narration (970), embedding success (706), structured success (622) and structured invalid-schema (592) all use a direct await.
- Final non-completed narration record (972): this is a failure path (timeout/abort). The partial result object is unchanged. Behaviour change: a rejecting recorder used to reject the call and a hanging one used to hang; now both return the partial after at most 2 s. 2 s is acceptable for a turn that already ran a stream. See N2.
- Cloudflare-Worker-style runtimes: guaranteed are the caller's error or partial within about 2 s plus the write time, no unhandled rejection, and no timer left. Not guaranteed: once the bound elapses the write keeps going un-awaited with no `waitUntil`, so the isolate may end it and the row is lost. A row is certain only if the recorder settles inside 2 s or the runtime stays alive. The existing recorder is already best effort (it logs insert errors). See N3.

### `normalizeUsage` against decision 5 (read, by `Number` semantics)

| Input cost | Result | OK? |
|---|---|---|
| `"0.04"` | 0.04 | yes |
| `" 0.04 "` | 0.04 (`Number` trims) | yes |
| `"0.04abc"` | NaN, so 0 | yes |
| `""` / `"   "` | 0 (blank guard) | yes |
| `"1e3"` | 1000 | yes (valid numeric) |
| `"-1"` | 0 (`>= 0`) | yes |
| `"Infinity"` | 0 (`isFinite`) | yes |
| `"0x10"` | 16 (`Number` accepts hex/`0b`/`0o`) | questionable, N1 |

Token fields accept only finite non-negative numbers (floored); string token counts give 0. It is used on every path listed above. Routing embedding success through it changes a normal OpenRouter embedding row only when the provider sends invalid values. Typical `{prompt_tokens, total_tokens, cost}` records identically. New: `completion_tokens`/`eval_count` and `prompt_eval_count` are now honoured, and `total_tokens` is still ignored (it was ignored before too).

### Original error, single body read, null-body TypeError

The original error is rethrown on every changed path (571-578, 701-704, 832-837, 840-850, 942-958). The body is read at most once per response: non-2xx reads `text()` once and parses it, and success reads `json()` once. A 200 null body skips the read. A null decoded embedding body throws the same native `TypeError` as HEAD (the test compares the message).

### Scope

Within the judged hunks I found nothing outside decisions 1-6, apart from the behaviour change at 972 (N2) and the embedding success field widening described above, both of which follow from decisions 2 and 5.

### New findings (ranked)

1. **N2, Low, owner-decision.** `gateway.ts:960-972`. Non-completed narration now swallows a recorder rejection or hang and returns the partial. Root cause: decision 2 applies the helper to the final timeout/abort record. This is consistent with "recording never replaces the caller's outcome", but a broken recorder on aborted turns is now silent apart from the recorder's own log. Confirm intended.
2. **N1, Low, owner-decision.** `gateway.ts:126`. `Number(rawCost)` accepts `"0x10"`, `"0b11"` and `"0o7"` as cost. Root cause: `Number` string grammar. Providers do not send these, and the effect is a wrong positive cost rather than a crash. A decimal-only regex would close it.
3. **T1, Low, fix-now (test-only).** `gateway.test.ts:1015-1030`. The sanitiser test does not cover `"0.04abc"`, `" 0.04 "`, `"-1"`, `"Infinity"`, `"0x10"`, null or boolean, and its error variant asserts only `.toThrow()`. Root cause: the sample list misses partial-parse inputs. Break (g) (`parseFloat`) passed all 65 tests.
4. **T2, Low, fix-now (test-only).** `gateway.test.ts:974-1007`. The bound and rejection tests assert call count but not row contents. No test pins that success paths and the structured invalid-schema path use a direct await (a recorder rejection propagates). Switching those to the helper would go unnoticed.
5. **N3, Info.** `gateway.ts:137-149`. After the bound, the write is detached. Without `waitUntil` a Worker may drop it. Accepted by decision 2. Record it in the deployment docs if Workers become a target.
6. **N4, Info.** `gateway.ts:121-123`. No upper bound on token counts, so a huge value can overflow the int column and the insert fails (logged, row lost). Permitted by decision 5.

### Tests: what each new round 2 test pins

| Test (lines) | Row contents | Rec count | Fetch count | Caller error |
|---|---|---|---|---|
| decoded body null/1/'text'/[] (966-973) | yes (zeros, succeeded false) | yes | yes | yes (message only) |
| bound, four paths (974-993) | no | yes | yes | yes |
| recorder rejection, four paths (994-1007) | no | yes | yes | yes |
| callback same-event usage (1008-1014) | yes (9/2/0.04) | yes | yes | yes |
| sanitiser (1015-1030) | yes on success and error rows | yes | n/a | success yes, error only `toThrow()` |

Not caught: break (g), any success-path or invalid-schema switch to the helper, and wrong row values on bound or rejection paths.

### Controlled breaks (gateway.ts only, one at a time)

SHA-256 before the first break: `5f267866f44eb7cdc796fd83781fb5e8b67cdb8df1d98b79f093c41fc60a2306`. Each break was applied by an exact-match script (each pattern asserted unique). The script ran `npx vitest run src/lib/ai/gateway.test.ts`, restored the file byte-exact from a `cp -p` backup, and the SHA was re-checked before the next break. Every restore matched.

| Break | Result | Failing tests |
|---|---|---|
| (a) vector inspection moved after the catch | CAUGHT, 1 failed / 64 passed | accounts for decoded embedding body null |
| (b) unbounded await before the bounded race | CAUGHT, 5 failed / 60 passed | four "bounds a pending recorder" tests; also callStructured "credit rejection" timed out at 5020 ms |
| (c) `.catch` removed from the race element | CAUGHT, 5 failed / 60 passed | round 1 "preserves the original error when recording fails"; four "preserves the original error on recorder rejection" tests |
| (d) usage assignment moved after `onChunk` | CAUGHT, 1 failed / 64 passed | captures usage before invoking the callback for the same event |
| (e) structured helper changed to a direct `record` | CAUGHT, 2 failed / 63 passed | bounds ... structured; preserves ... structured |
| (f) `cost >= 0` dropped | CAUGHT, 1 failed / 64 passed | sanitizes negative usage on embedding and narration success and error |
| (g) `Number` changed to `parseFloat` | NOT CAUGHT, 65 passed | none (see T1) |

Final SHA after all breaks and checks: `5f267866f44eb7cdc796fd83781fb5e8b67cdb8df1d98b79f093c41fc60a2306`, identical. No break remains in place.

### Final checks (restored tree, from `apps/web`)

- `npx vitest run src/lib/ai`: exit 0. `Test Files 14 passed (14)`, `Tests 313 passed (313)`.
- `npm test`: exit 0. `Test Files 162 passed (162)`, `Tests 2040 passed (2040)`. The done note reported 2038. The difference is likely concurrent test additions elsewhere in the tree. I did not investigate it.
- `npm run typecheck` (`tsc --noEmit`): exit 0, no output.

### Run versus read

Run: the seven breaks with the gateway test file, the three final checks, sha256sum, and read-only `git diff`/`git status`/`git show`. Read only, not executed in isolation: the `normalizeUsage` input table (derived from `Number` semantics), the Worker-runtime behaviour, and the path-table rows not covered by a break. I did not verify the real Supabase recorder's behaviour or any production runtime. No database, build, dev-server, network or model commands were run.

**Verdict: APPROVE** (no blocking findings; N1/N2 for owner decision, T1/T2 recommended test hardening).
