## Why

Readers need to find moments within long chapters without losing their place. Phase 8 (Polish) already provides keyword search; this change connects that surface to chapter reading as authorized in the handoff.

## What Changes

- Deep-link chapter results with the query and existing chapter anchor.
- Add debounced server-backed chapter navigation search on desktop and mobile.
- Highlight query terms safely in rendered prose, with next/previous match navigation.
- Group result snippets by chapter and filter All / Chapters / Entities.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `full-text-search`: Chapter reading integration, grouped snippets, and result filters.

## Impact

Story dashboard, chapter navigation, search page, server search enrichment and a session-bound read endpoint. Existing `search_story` remains the membership-checked FTS source. Matched chapter metadata/prose is read only on the server to derive headings and additional snippets; no migration or new persisted state is needed.

## Non-goals

Semantic search, paid model calls, chapter editing, import changes, production writes, and genre/universe/media conditionals.

## Model complexity

Medium-high: DOM safety, asynchronous search races and authorization need focused verification. Preserve the dispatch allocation: Codex Builder implements and tests; independent Codex B reviews; Claude Opus 5.5 Manager assesses acceptance. No model switch or delegation is needed for these bounded tasks. Escalate to the Manager if authorization or scope changes; no paid calls are authorized.

## Checkpoint

Builder implementation and automated checks complete. See tasks.md and `handoffs/2026-10-22-done-chapter-search.md` for verification and manual walkthrough steps. Next: independent Codex B review. No unresolved owner decisions. Continue from CLI status rather than regenerating artifacts after a model switch.
