## Why

The Hunter x Hunter folder is ready for session zero, but the importer assigns a fixed Naruto world schema, skips its named reference headings, and can persist GM-only sources in member-readable archives and entity history. A campaign-owned configuration and one audience-aware preflight let the same importer start this campaign with zero chapters while preserving the existing unconfigured import path.

## What Changes

- Read optional `<campaign>/storyforge-import.json` (or explicit `--config <path>`) with Zod validation. Configure universe/schema/progression/resolution, source selection/audiences, external public rules, section severity and defaults for newly created stories.
- Share one deterministic preflight between dry and write paths, including every storage sink, malformed-heading detection, intentionally empty transcripts and full public entity name/type manifest.
- Partition selected source material once before parsing or persistence. Preserve private Markdown documents/fragments with source and section provenance in the existing private universe store; omit excluded sources and private images from all public sinks.
- Recognize configured source-driven named headings and retain safe provenance. Put campaign facts in the campaign JSON, never genre/universe/media branches in importer or engine code.
- Reject previously pinned or nonempty targets before model calls/writes. Guard script writes to loopback Supabase unless `--allow-remote` is explicit; print created IDs and actual per-table counts.
- Have the third builder author the HxH configuration and save an offline dry-run manifest for Manager approval. No import is authorized by this proposal.

## Capabilities

### New Capabilities

None. Configuration extends the existing campaign-import capability.

### Modified Capabilities

- `campaign-import`: configured import contract, audience-safe preflight/storage, source-driven heading entities, empty campaigns, target eligibility, CLI locality and compatibility.

## Impact

Build-plan Phase 8 polish of existing import functionality, using already implemented Phase 2 schemas/versioning and current private-universe persistence. No new phase dependency, migration, dependency, model role, table, column or `canon_exceptions` write. Existing entities/history, source archives and asset storage remain member-readable; secrets must never reach them. Existing summarizer compression, Zod parsing, budget checks and usage recording remain the only import model path.

Changes are restricted during implementation to importer modules/tests, import CLI scripts/tests and the campaign configuration/evidence files listed in tasks. No application UI or bridge implementation change is proposed. Coordinate script claims with the concurrent Claude bridge job.

## Non-goals

GM raw-document browsing screen; hidden tracked entities; structured clocks; new progression/dice models; generalized parsing of arbitrary player sheets; migration or new RLS; changed `canon_exceptions` tables; public-data cleanup/backfill; generation, database execution, deployment or promotion. Private NPCs initially remain GM reference documents, not entities. Generated prose is not guaranteed spoiler-free by source isolation.

## Model complexity

High for audience partitioning and sink verification; medium for configuration/CLI and heading parsing. Use the Manager's available Codex Builder lane for all three sequential jobs and a different author/model for independent review; current Reviewer writes specs only. Manager (Claude Opus 5.5, as dispatched) reviews decisions and acceptance. A current lighter Claude Sonnet allocation is acceptable for bounded fixture/config work under that review, not sole privacy approval. Use the current available Codex review model; no unverified provider SKU, subscription entitlement, price or benchmark is assumed. Planning uses this current Codex session; no model switch/subagent or paid call is needed. Escalate unclear source audience or a security failure to Manager rather than loosening checks.

## Checkpoint

Authoritative input: `handoffs/2026-11-23-reviewer-campaign-import-config-spec.md` and its binding decisions. Proposal, design, campaign-import delta spec and tasks are complete; `openspec validate campaign-import-config` passed. CLI reports all planning artifacts done. Resume with `openspec status --change campaign-import-config --json`; preserve completed artifacts if changing models. Next is independent Manager review and authorized builder job 1; implementation remains pending. Exact validation output is in `handoffs/2026-11-23-done-campaign-import-config-spec.md`.
