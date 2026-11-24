# Done note: GM-only rule visibility re-review 4

**By:** Codex B, Reviewer (GPT-6) **Date:** 2026-11-22 **Handoff:** Manager's Re-review 4 message, R3.1 only.

## Result

Done: **APPROVE — R3.1 closed**, within the explicit current-pin backfill scope. Full-tree acceptance remains separate.

## What was done

- Appended Re-review 4 to `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`, with all requested file/line determinations and check output.
- Reviewed migration 000006, timestamp immutability, guarded first pin, SQL regressions, types/docs and existing write paths. No production whole-story copy INSERT was found; existing creation/import/upgrade/transfer/schema/archive/delete paths do not attempt timestamp replacement.
- Confirmed first-pin/clear/retry and creation-with-pin/clear/retry both refuse without changing the row; earlier private-read and transfer rules remain intact.

## Checks

| Check | Result | Actual output |
|---|---|---|
| Required scoped engine/import tests | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 277 passed (277)`; 1.99s. |
| Typecheck | PASS, exit 0 | `tsc --noEmit`; no diagnostics. |
| Full suite as observed | FAIL, exit 1 | `Test Files 2 failed / 122 passed (124)`; `Tests 3 failed / 1379 passed (1382)`; 5.55s. |
| Database, Supabase, build, network, real import, source mutation | SKIPPED | Prohibited by dispatch. Manager-reported local GM SQL/RLS/four other SQL/advisors PASS distinguished from independent execution. Later moderation migration not applied or reviewed. |

## Failed or skipped

Full suite failed: deadlines.test.ts:254 and :268, exit-criterion.test.ts:341, all `AssertionError: expected +0 to be 1 // Object.is equality` for locked counts. Details preserved in appended review. These are outside this timestamp patch; their root cause was not diagnosed here. All skips listed above; no repeated run concealed failures.

## Questions for the owner

None for this scope. Backfill cannot reconstruct pins cleared before 000006; this is the explicit Manager scope and is documented.

## Review

**Reviewer:** Codex B, independent of the Builder implementation.

- **R3.1 CLOSED:** `supabase/migrations/20261122000006_universe_first_pinned_at.sql:16` and `:58` require durable never-pinned provenance in both RPC and trigger exception. Timestamp recording at `:36`–`:50` is immutable under ordinary server/client writes. SQL `gm_only_rule_visibility.sql:320`–`:382` covers both lifecycle attacks, full-row refusal stability and exception reuse. Removing either guard fails its respective SQL assertions.
- No new fix-now or owner-decision finding. No implementation, promotion or unrelated full-suite approval given.

## Next

Manager closes R3.1 and routes deadline/turn-lock failures to the concurrent job before final whole-tree acceptance. **APPROVE** for this scoped re-review; no owner gate cleared.
