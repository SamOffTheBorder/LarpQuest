# Done note: campaign-import-config specification

**By:** Codex, Reviewer lane (GPT-6)  **Date:** 2026-11-23  
**Handoff:** `handoffs/2026-11-23-reviewer-campaign-import-config-spec.md`

## Result

Done: authored the OpenSpec change and three sequential builder jobs; validation passed. Implementation and independent Manager review remain pending.

## What was done

- Created `openspec/changes/campaign-import-config/` with CLI metadata, `proposal.md`, `design.md`, `specs/campaign-import/spec.md` and `tasks.md`.
- Specified campaign-owned configuration, shared preflight, complete sink manifests, complementary public/private partition, existing private-version persistence, empty transcripts, source-driven heading types, CLI locality/target guards and story-default semantics.
- Recorded all binding HxH values, including four log / 45 warn original sections (no campaign block), additional universal rules counted separately, private NPCs as documents, optional character fields, no prepared copy and no new migration/dependency/UI.
- Assigned disjoint behavior blocks and dedicated tests to three roughly 90-minute sequential builder jobs; recorded fail-closed intermediate audience seam if needed, acceptance scenarios, canary matrix and resume checkpoints. No builders/subagents were launched.

## Checks

| Check | Result | Output or evidence |
|---|---|---|
| OpenSpec validation | pass, exit 0 | Exact output below |
| OpenSpec artifact status | pass | `isComplete: true`; proposal/design/specs/tasks all `done`; “All planning artifacts are complete; review tasks before implementation.” |
| Requirements/scenarios | pass (artifact structure) | Delta uses SHALL/MUST and exactly `#### Scenario:` headings; every requirement has scenarios. This is formatting verification, not independent approval. |
| Scoped writes | pass | Only the new change folder and this note were written; STATUS/logs/campaign/application/other changes untouched by this task. |
| Import, database, models, builds | skipped | Explicitly forbidden by handoff; no importer invocation, runtime check, external model/network request, app test/build or database operation performed. |

Command:

```text
openspec validate campaign-import-config
```

Output (exit 0):

```text
Change 'campaign-import-config' is valid
```

## Failed or skipped

No executed check failed. Runtime, test/build and RLS checks were skipped by scope. Validation confirms OpenSpec structure, not implementation correctness or privacy. Existing application/script work remains concurrent and unreviewed by this spec task.

## Decisions needing a scope interpretation

- **Private images cannot be stored GM-only in the existing asset bucket.** `apps/web/src/lib/import/campaign-supplemental.ts:67–91` uploads into the existing asset ledger/bucket; `supabase/migrations/20260906000003_campaign_import_sources.sql:45–65` grants story-member reads. Nearest safe no-migration behavior is specified: omit private image bytes and metadata, report path-only diagnostics, keep originals on disk. Required private HxH Markdown still goes into the private universe store. No private image store is promised.
- **Race-proof virgin-target eligibility is not possible through the present pin RPC alone.** `apps/web/src/lib/import/campaign-importer.ts:425–433` calls the existing RPC; `supabase/migrations/20261122000006_universe_first_pinned_at.sql` checks lifetime/current pin and chapters but not competing entity/turn insertion. Design decision 6 requires owner-only single-writer staging and repeated eligibility checks, explicitly without claiming transactional exclusion. A stronger guarantee requires a later authorized RPC migration, outside the binding scope.
- **“Exactly as today” has two explicit operational exceptions.** Current CLI has no locality check (`apps/web/scripts/run-import.ts:27–45`); current importer rejects only existing chapters at its initial guard (`apps/web/src/lib/import/campaign-importer.ts:216–229`). Decisions 8/9 require virgin-target and remote-write refusal even for legacy invocations. Parsing/schema/rules/source/output fixtures stay pinned when config is absent; unsafe operational behavior does not. This is documented rather than silently redefining legacy compatibility.
- **49 is not the complete rule count once external v2 is included.** `apps/web/src/lib/import/universe-builder.ts:134–175` emits one rule per H2 section. The four original campaign files retain 4 log/45 warn; added universal sections are separately counted warn. No owner decision was reopened.

## Questions for the owner

None required to finish the specification. Manager should acknowledge the image/concurrency/legacy interpretations above before dispatch; all campaign policy choices in the brief were carried forward.

## Review

**Reviewer:** Pending Manager or another eligible author/model; author has not approved own specification.

- Manager-decision: confirm the documented scope limits and dispatch the three jobs in order.
- Independent review must inspect all public sink payloads and exact raw private preservation, not only dry-run summaries or passing helper tests.

## Next

Manager reviews the change and dispatches builder job 1 after coordinating the import-script claim. The later implementation skill is `$openspec-apply-change campaign-import-config`; this note does not authorize implementation, import, database/model calls or promotion. Leave task checkboxes unchecked until real implementation evidence exists. Shared claim/log edits were skipped because the handoff restricts writes to this change folder and this note.
