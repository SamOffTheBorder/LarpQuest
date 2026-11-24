# Handoff: Claude subscription route, gateway side, round 3 (one consequence of the key-lookup fix)

**From:** Manager  **To:** Builder (the same Codex session as rounds 1 and 2)  **Date:** 2026-11-23
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `claude-subscription-route` task 2.6, round 3

## Goal
Your round 2 caller report found that the key lookup now throwing has one bad consequence: in `apps/web/src/lib/memory/arc-compaction.ts:72` the lookup runs before that function's own error-to-outcome handling, so a failed lookup after the chapter memory was already saved makes `memory-worker.ts` mark the saved chapter memory and its queue row failed. Fix that, and the same ordering in `apps/web/src/lib/memory/generate.ts:61`.

## Manager decisions (binding)
1. In `arc-compaction.ts`, a key lookup that throws is handled like any other arc-compaction failure: it becomes that function's failed outcome and never marks an already saved chapter memory failed. Move the lookup inside the existing handling; do not add a second catch in the worker.
2. In `memory/generate.ts`, a key lookup that throws becomes the same failed-memory outcome an embedding failure gives today (the queue retries it); publication is untouched either way.
3. No other caller changes. `api-key.ts` stays as round 2 left it.

## Scope
- **Do:** `apps/web/src/lib/memory/arc-compaction.ts`, `apps/web/src/lib/memory/generate.ts`, their tests, `memory-worker.test.ts` if the regression is best shown there; a `## Round 3` section appended to `handoffs/2026-11-23-done-claude-route-2-gateway.md`.
- **Do not touch:** anything else. No new dependency. Do not tick tasks.
- Checks from `apps/web`: the changed test files, the full suite (`npm test -- --configLoader native --pool threads`), `npm run typecheck`. No network, model, database, build or git steps.

## Acceptance checks
- [ ] A test in which the chapter memory saves, the arc-compaction key lookup throws, and the chapter memory and its queue row end as succeeded with the arc outcome failed: shown failing before the fix (paste the line).
- [ ] A test in which the chapter-memory key lookup throws and the outcome is the ordinary failed-memory outcome: shown failing before the fix if it differs today, otherwise say it already held.
- [ ] Suite and typecheck totals pasted as they are.

## Return format
The `## Round 3` section: root cause in one line, file and line changed, test names, real check output.

## If blocked
Write the question in the done note and stop.

## Gate
None.
