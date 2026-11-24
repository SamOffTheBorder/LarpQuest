## 1. Search data and safe text (under two hours each)

- [x] 1.1 Add query normalization, literal match ranges, safe snippet grouping and server narrative-text extraction with pure logic tests.
- [x] 1.2 Enrich session-bound FTS results with filtered chapter metadata, headings, counts and snippets; add authenticated chapter-search endpoint and authorization/failure tests.

## 2. Reading integration (under two hours each)

- [x] 2.1 Add DOM text-node highlighting and match navigation with tests for splitting and inline markup; DOM cleanup remains a manual walkthrough check.
- [x] 2.2 Integrate debounced desktop/mobile navigator search, query/anchor history and the dashboard reading wrapper.
- [x] 2.3 Update Search page with grouped multi-snippet cards, chapter deep links and kind filters.

## 3. Verification and return (under two hours each)

- [x] 3.1 Run OpenSpec validation, web tests, typecheck and production build; record actual results and any limitations.
- [x] 3.2 Write the done note with changed files, root causes and manual steps for independent review.

## Model complexity and checkpoint

Use the proposal's dispatch allocation. Builder work complete; OpenSpec validation, 109 test files / 1072 tests, typecheck, production build and scoped lint pass. No database migration was needed. Done note: `handoffs/2026-10-22-done-chapter-search.md`. Next: independent Codex B review and browser walkthrough; no unresolved owner decisions. Do not regenerate completed artifacts after a model switch.

## 4. Review fixes

- [x] 4.1 Restore RPC-level hidden and rolled-back chapter exclusion alongside archived exclusion.
- [x] 4.2 Debounce reader highlighting, skip empty scans and preserve immediate arrival.
- [x] 4.3 Align narrative entity decoding with rendered prose for supported references and verify count parity and the documented limitation.
