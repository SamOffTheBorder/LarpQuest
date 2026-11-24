# Done note: gateway usage on failure

**By:** Codex (Builder)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-gateway-usage-on-failure.md`

## Result
Done; the scoped failure-accounting changes and regression tests are ready for independent review.

## What was done
- Root cause: embedding and narration handled provider failures outside a common attempt-accounting path, and discarded usage in HTTP error bodies. Unexpected midstream exceptions also escaped before the final usage write.
- Embedding transport rejection and response JSON decode failure previously wrote no row; now each records a failed zero-usage row and rethrows the original error (`apps/web/src/lib/ai/gateway.ts:660`). Embedding HTTP errors previously wrote zeros; now readable provider usage, including cost, is recorded (`gateway.ts:673`). The existing missing-vector failure now preserves its original error if the recorder rejects (`gateway.ts:688`).
- Narration request rejection previously wrote no row; now a submitted attempt records failed zero usage (`gateway.ts:810`). HTTP errors previously recorded zeros; now readable body usage and cost are recorded (`gateway.ts:840`). Admission refusal before fetch remains unrecorded.
- Midstream timeout/abort already recorded available usage and returned partial prose with `completed: false`; other midstream errors previously escaped without a row. They now record known usage as failed and rethrow the same error (`gateway.ts:947`). The test covers a previously received usage event and an ordinary stream error.
- Failed rows use the existing `succeeded: false` column. `usage.ts` needed no change. On an injected recorder rejection, the scoped failure paths catch it and preserve the original error. Contrary to the handoff's expectation, `callStructured` awaits its recorder without catching a rejection, so a rejecting injected recorder can mask its original error; the real recorder logs and swallows returned database insert errors, but can still reject if its client or insert throws. Structured calls are outside scope and unchanged.
- Added seven regression cases at `apps/web/src/lib/ai/gateway.test.ts:927`; existing tests were not changed.

## Checks
| Check | Result | Output or evidence |
|---|---|---|
| New tests before fix | Expected failure | `Test Files 1 failed (1); Tests 7 failed \| 36 skipped (43)`. The failures were embedding transport, invalid JSON, HTTP; narration transport, HTTP; recorder failure; midstream failure. Missing rows appeared as `expected [] to deeply equal [...]`; HTTP rows had 0 tokens/cost instead of 9/2/0.04; recorder was called 0 times. |
| Full suite, `npm test -- --configLoader native --pool threads` | Pass | `Test Files 156 passed (156); Tests 1952 passed (1952)` |
| `npm run typecheck` | Pass | `tsc --noEmit`, exit 0 |
| Provider/network/database/build | Skipped as instructed | Tests used mocked fetch; no database commands, registry access, build or dev server. |

## Failed or skipped
The first attempt to append tests used a root-relative path while already in `apps/web`: `Add-Content: Could not find a part of the path ... apps\web\apps\web\src\lib\ai\gateway.test.ts`; the following test command therefore reported `1 skipped` and `36 skipped`. The tests were subsequently added at the correct path and the required pre-fix failures captured above. One later test command ran from the repository root and failed with `npm error enoent ... LarpQuest\package.json`; the full suite was then run successfully from `apps/web`. Independent review remains pending.

## Questions for the owner
None.

## Review
**Reviewer:** pending (different agent than author).

## Next
Manager: dispatch independent review, then update the docs describing the prior gap. Consider separately whether the out-of-scope structured path should preserve the original error when an injected recorder rejects.

## Round 2

Round 2 was started by the Codex builder, which was cut off by a usage limit after a partial edit of `normalizeUsage`, and completed by a Claude Sonnet helper. On pickup the helper found `gateway.ts` and `gateway.test.ts` already holding the whole round 2 implementation and its tests (the describe block "round 2 failure accounting", `gateway.test.ts` lines 960-1031); the helper reviewed it against the six decisions, changed no code, and ran the checks.

Honest limit: the brief asks for the new tests to be shown failing before their fix. That could not be shown, because the fix was already in the file when the helper arrived and no source was reverted (no git changes allowed, and a temporary break was not acceptable while a reviewer was running). The tests were read for sensitivity instead; no before-fix failing summary exists.

Per decision (`apps/web/src/lib/ai/gateway.ts`):
1. Null or non-object embedding body: `embedText` inspects the decoded body inside the try (lines 694-700), so `null`, a number, a string or an array records one failed row and rethrows the same error (TypeError for `null`). Tests: `gateway.test.ts` 966-973.
2. Helper `recordFailedUsage` (139-149) with constant `FAILED_USAGE_WAIT_MS = 2_000` (137). It catches a recorder rejection, races the write against the 2,000 ms bound, clears its timer, and a late rejection is already handled by the inner `.catch`. Used for embedding (702), narration transport (834), narration HTTP (847), ordinary midstream error (947), the final non-completed narration record (972) and the structured provider failure. Success paths still await `deps.usage.record`. Tests: 974-1007.
3. Usage captured before the callback: `processLine` assigns `usage` (880-882) before `await args.onChunk` (887). Test: 1008-1014.
4. `callStructured` provider-failure record (573) uses the helper. The record for an invalid-schema attempt (592) is unchanged: a recorder failure there still stops the call, as before.
5. `normalizeUsage` (121-135) checked line by line and left as is: tokens are finite and zero or more, floored, else 0; cost is a finite number of zero or more, or a non-blank string whose whole value parses to one, else 0 (negative, NaN, infinity, object, empty or whitespace string, non-numeric string all give 0). Used on every path including embedding success. Table test: 1015-1030, covering success and error bodies for embedding and narration.
6. Unchanged: roles, models, budgets, retries, pricing, error types and messages, `usage.ts`.

Fetch-count assertions (`toHaveBeenCalledOnce`) are in all the new failure tests.

Checks (from `apps/web`): `npx vitest run src/lib/ai/gateway.test.ts` exit 0, 65 passed (65). `npm test` exit 0, Test Files 162 passed (162), Tests 2038 passed (2038). `npm run typecheck` exit 0, no errors.

Not done as decided: the before-fix failing summary (see above). Nothing else.
