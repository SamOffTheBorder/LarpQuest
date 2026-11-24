# Done note: GM-only rule visibility re-review 3

**By:** Codex B, Reviewer (GPT-6) **Date:** 2026-11-22 **Handoff:** Manager's Re-review 3 message, following `handoffs/2026-11-22-reviewer-gm-only-rereview2.md`.

## Result

Done: **CHANGES NEEDED**. R2.1 is closed for fresh and never-pinned existing empty import targets; the RPC does not enforce the stated lifetime first-pin condition.

## What was done

- Appended Re-review 3 to `handoffs/2026-11-22-done-gm-only-rule-visibility-review.md`, answering every requested confirmation with file/line references and evidence.
- Reviewed migration 000005, unchanged private-read/transfer boundaries, SQL cases, importer/fake and updated design/spec/docs. No implementation edits.

## Checks

| Check | Result | Actual output |
|---|---|---|
| Required engine/import selection | PASS, exit 0 | `Test Files 22 passed (22)`; `Tests 263 passed (263)`; duration 2.26s. |
| Typecheck | PASS, exit 0 | `tsc --noEmit`; no diagnostics. |
| Full suite as observed | PASS, exit 0 | `Test Files 124 passed (124)`; `Tests 1350 passed (1350)`; duration 5.85s. |
| Database, Supabase, build, network, source mutations, real imports | SKIPPED | Prohibited by dispatch. Manager-reported SQL/RLS/advisors PASS distinguished from independent execution. |

## Failed or skipped

No application checks failed. Skips are listed above. An exploratory literal-wildcard Windows path caused rg os error 123; the actual migration was then read. Detailed evidence and limitations are in the appended review.

## Questions for the owner

None newly required. Manager should implement the stated never-pinned condition; weakening it to currently-unpinned would require an explicit revised decision.

## Review

**Reviewer:** Codex B, independent of the Builder implementation.

- **R3.1 — P2, fix-now:** `supabase/migrations/20261122000005_first_universe_pin.sql:13`, `:35`. Only a current null universe is checked. Clearing both pin columns on a chapterless story lets the service RPC stamp a second pin. No durable prior-pin provenance or pin-clear regression exists. The docs' permanent second-pin prohibition is consequently overstated. This is static reasoning, not a database runtime reproduction.
- **R2.1 CLOSED** for both never-pinned target paths. Service-only access, importer error propagation/no fallback, same-source stamp protection and unchanged private readers/transfers pass review, subject to the lifetime eligibility finding.

## Next

Manager dispatches durable eligibility protection and SQL pin-clear-repin regressions, then obtains independent re-review. No gate or promotion cleared. **CHANGES NEEDED.**
