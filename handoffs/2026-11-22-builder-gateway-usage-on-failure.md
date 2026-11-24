# Handoff: every model call writes a usage row, including the failure paths of embeddings and narration

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** bug fix against project constraint 8 (no OpenSpec task; recorded in `handoffs/STATUS.md`)

## Goal
Project constraint 8 (`CLAUDE.md`): every model call writes a `usage_log` row, including calls that fail after tokens were billed. A docs review found paths in the AI gateway where that is not true. Fix exactly those paths, prove each with a test, and change nothing else about how calls, retries, budgets or errors behave.

## The gap, as found by the reviewer (verify each yourself before changing it)
From `handoffs/2026-11-22-done-model-tiers-6-1-docs-review.md`, finding 2, in `apps/web/src/lib/ai/gateway.ts` (line numbers as of the review; the file may have moved slightly):
- Embedding call: a rejected `fetch` (about line 661) escapes with no usage row; a JSON decoding failure of the response (about line 687) does too; a non-2xx response (about line 673) records zero even when its JSON body carries usage and a cost.
- Narration (streaming) call: a rejection of the request (about line 820) escapes before any usage row; a non-2xx response (about line 836) records zero without reading usage the body may report.
The structured-call path (`callStructured`) and the media gateway already record failed and invalid attempts; read them first and follow their pattern.

## Read first
- `apps/web/src/lib/ai/gateway.ts` in full, `gateway.test.ts`; `apps/web/src/lib/ai/usage.ts` (what a usage row holds: role, model, tokens, cost, any status or error marker), `spend.ts`, `budget.ts` (read only); `apps/web/src/lib/ai/media-gateway.ts` (read only, for the pattern)
- `supabase/migrations`: the definition of `usage_log` (columns and checks), read only
- `CLAUDE.md` constraints 6, 7 and 8

## Manager decisions (binding)
1. **One row per physical attempt on every path**, written with the role the call declared and the model it resolved: success, non-2xx, transport rejection, timeout or abort, and undecodable response.
2. **What the row says.** When the provider's response (of any status) carries usage or a cost that can be read, record what it reports. When nothing can be read (the request never completed, or the body is not JSON), record zero tokens and zero cost, and mark the row as a failed attempt in whatever way `usage_log` and the existing recorder already support for failed structured calls. Do not add a column or a migration; if the table has no way to mark a failure and the existing failed-attempt rows are indistinguishable from successes, keep that as it is and say so in the done note.
3. **The original error wins.** Recording must never replace, swallow or delay the error the caller would have received: same error type and message as today. If writing the usage row itself fails on a failure path, the original error is still thrown (follow what `callStructured` does in that situation and say what that is).
4. **A streaming call that fails midway** (after some tokens were streamed): say what is recorded today; if nothing is, record what is known at the point of failure by the same rule. Do not change what the caller receives.
5. **Nothing else changes:** no retry added or removed, no budget check moved, no change to pricing, to missing-cost handling (a response without a cost still records zero: that is a separate open owner decision), to model resolution, or to any other call path.

## Scope
- **Do:** `apps/web/src/lib/ai/gateway.ts`, `gateway.test.ts`; the done note. If `usage.ts` needs a small change to accept a failed-attempt record the way the structured path already does, say so and make only that.
- **Do not touch:** `media-gateway.ts`, `spend.ts`, `budget.ts`, `roles.ts`, anything under `lib/engine/`, migrations, `database.types.ts`, docs (a docs job is describing the current gap right now and will be updated by the Manager afterwards), `package.json`, `.env.local`, `.env.development.local`.
- Checks: from `apps/web`, `npm test -- --configLoader native --pool threads` (plain `npm test` fails in the sandbox with `spawn EPERM`) and `npm run typecheck`. No network or provider call (tests mock `fetch`), no database commands, no registry access, no `npm run build`, no dev server, no git branch or commit steps. Other builders are active in dice export files: a failure located only there is theirs; rerun once, then report.

## Acceptance checks
- [ ] One test per path listed in "The gap" (five), each asserting the usage recorder was called once with the declared role, the resolved model and the expected tokens and cost, and that the caller still receives the same error as before. Show for each that it fails against the current code (run the new tests before the fix and paste the failing summary).
- [ ] A test that a non-2xx body reporting `usage.cost` is recorded with that cost.
- [ ] A test that a failing usage write on a failure path does not mask the original error.
- [ ] Existing gateway tests unchanged and passing; full suite and typecheck pass (paste totals).

## Return format
Write `handoffs/2026-11-22-done-gateway-usage-on-failure.md` from `~/.agents/templates/done-note.md`: for each path, what was recorded before and what is recorded now, with file and line; the bug's root cause in one or two sentences; real check output; anything not done as decided.

## If blocked
Stop and write the question in the done note. Do not widen scope.

## Gate
None.
