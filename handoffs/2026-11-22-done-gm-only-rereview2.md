# Done note: GM-only rule visibility re-review 2

**By:** Codex B, Reviewer (GPT-6) **Date:** 2026-11-22 **Handoff:** `handoffs/2026-11-22-reviewer-gm-only-rereview2.md`

## Result

Done: scoped review completed, **CHANGES NEEDED**. R1.1 and R1.2 are closed; a fresh-import inheritance regression remains.

## What was done

- Appended the requested **Re-review 2** section to `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`, with the ranked finding, all seven determinations, exact file/line references, test limitations and observed failures.
- Reviewed creation/insert/update/upsert boundaries, trigger execution roles, backfill, protected reads, transfers, importer, premise/guided creation, context/validation, Rules, schema edits, upgrades and docs.
- Wrote only handoff notes/history/status. Claim returned for Manager disposition; source unchanged.

## Checks

| Check | Result | Actual output or evidence |
|---|---|---|
| Required five engine test files, native config/threads | PASS, exit 0 | `Test Files 5 passed (5)`; `Tests 86 passed (86)`; 464ms. |
| `npm run typecheck` | PASS, exit 0 | `tsc --noEmit`; no diagnostics. |
| Full suite as observed | FAIL, exit 1 | `Test Files 2 failed | 121 passed (123)`; `Tests 5 failed | 1295 passed (1300)`. Four gateway accounting/budget failures, one disabled image-prompt failure; full messages recorded in the appended review. Concurrent job owns those files. |
| SQL, database, advisors, build, network | SKIPPED | Prohibited by handoff. Manager's local SQL/advisor PASS is reported evidence, not independently rerun. |

## Failed or skipped

Full suite failed as above. No SQL, runtime import, browser, hosted-owner/grant inspection, build, network or source mutation was performed. No Graphify index exists; building one would exceed the allowed write scope. Exploratory path lookup errors and output truncation are recorded in the detailed review; targeted reads resolved the relevant code paths.

## Questions for the owner

None newly required. Manager must reconcile the existing-empty-story import lifecycle with the binding creation-only stamp before implementation; any exception requires an explicit revised decision. Existing unrelated owner gates remain unchanged.

## Review

**Reviewer:** Codex B, independent of the Builder/Manager implementation.

- **R2.1 — P1, fix-now:** `supabase/migrations/20261122000004_private_universe_inheritance.sql:14`; `apps/web/src/lib/import/campaign-importer.ts:249`. Import creates its private universe after story creation, then pins it via UPDATE. The trigger forces the stamp false, so future generation and Rules omit the imported private rules/canon. Passing importer mocks never execute that trigger. Detailed root cause and required regression are in the appended review.
- **R1.1/R1.2 CLOSED:** protected single-statement reads and creation stamp/current-owner predicates satisfy the binding decisions. SQL runtime evidence remains Manager-reported.

## Next

Manager dispatches the importer lifecycle correction and regression; add negative viewer-role coverage against a fully entitled story. Re-review afterward. Verdict: **CHANGES NEEDED**; no promotion or gate cleared.
