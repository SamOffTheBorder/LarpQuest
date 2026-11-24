## Why
Member-readable universe-version JSON and clone RPC returns currently expose the same rules/canon used by the engine. Page filtering cannot protect GM-only content.

## What Changes
- Route GM rules/canon to a separately protected immutable version row.
- Split validation flags into fixed member entries and private details atomically with chapter publication.
- Load private data only through trusted generation paths or authorized server page reads.
- Import exception sources privately; public clones omit private rows entirely.

## Capabilities
### New Capabilities
- `gm-only-rule-visibility`: private persistence, viewer projection, imports and clone boundaries.
### Modified Capabilities
None.

## Impact
Phase 8 polish of existing versioning and validation. Adds two tables, service-only atomic write wrappers, SQL tests, pure projections, UI and docs. No backfill, paid calls or deployment.

## Non-goals
No historical data cleanup, new moderation pipeline, private entity system, clone inheritance, schema migration application or production changes.

## Model complexity
High security/regression risk. Dispatched Builder implements and tests; separate Codex B reviews. No delegation or model switch required. Manager owns database application and promotion.
