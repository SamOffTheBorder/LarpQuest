## Why

Imported campaigns leave the turn counter at zero, misclassify or omit entities, and present unreadable rules and ambiguous validation status. The owner authorized importer repairs before a fresh import.

## What Changes

- Advance the turn counter and mark replayed chapter extraction complete without scheduling memory work.
- Parse named headings, bold bullets and roster rows, split paired people, and classify named groups generically.
- Section the Entities page by type, with controlled characters first.
- Split rule documents by section and root canon exceptions by number; render their Markdown with readable titles.
- Distinguish imported chapters that were never validated on Consistency.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `campaign-import`: complete import state, entity discovery and granular source rules.
- `entity-state`: grouped entity browsing.
- `rule-engine`: readable Markdown rule reference.
- `consistency-report`: explicit imported and unevaluated chapter status.

## Impact

Phase 8 polish of existing import and browsing capabilities. Changes affect import parsers/builders, dry-run output, importer tests, and three story pages. No migration, model call, production write or real import is required.

## Non-goals

No source-campaign edits, memory/embedding work, validator reports invented for imports, per-entity canon overrides, model presets, or changes to the existing universes fix.

## Model complexity

Medium implementation complexity with high regression risk around replay bookkeeping and parser coverage. Use the dispatched Codex Builder allocation for implementation and tests; a separate Codex B performs high-effort review. Manager allocation remains Claude Opus 5.5, medium-high, as specified by the owner. Lighter models may handle mechanical inventory only; scope or gate decisions return to the Manager. No model switching or delegation is needed in this run.

Checkpoint: proposal complete; design, delta specs, and tasks next. Continue existing artifacts rather than regenerating on a model switch. Escalate if a migration, paid call, or owner decision becomes necessary.
