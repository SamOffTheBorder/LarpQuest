## 1. Generation duration persistence and streaming

- [x] 1.1 Add `supabase/migrations/20260906000001_chapter_generation_duration.sql` for nullable `chapters.generation_duration_ms`; verify the existing member-gated `chapters` RLS covers the column and update generated Supabase types.
- [x] 1.2 Extend the chapter engine types/read columns and turn orchestrator to measure successful narrator generation, save the duration best-effort after publication, and cover success/failure behavior with focused tests.
- [x] 1.3 Extend the generation SSE protocol and TurnPanel with elapsed, advisory estimated remaining, and completed writing-time displays; test stream event handling and no-duration legacy chapters.

## 2. Collapsed chapter Quick Status

- [x] 2.1 Add member-gated, batched chapter-relevance reads from `entity_history`, return the required chapter entity identifiers/duration, and test player-controlled plus chapter-diff entity selection and deduplication.
- [x] 2.2 Build a generic schema-aware Quick Status renderer with an opaque-data fallback; render it collapsed above every chapter's prose and test closed-on-render behavior.

## 3. Complete campaign rules import

- [x] 3.1 Extend campaign input and the import CLI to recursively and deterministically load every Markdown rule file, failing before writes when the rule corpus is unavailable; add missing/nested-file tests.
- [x] 3.2 Build canon-bible input and one stable validator rule per imported file, pass both with `rules_only` context policy to `createUniverse`, and test that all four NarutoLarp rule paths/content are represented.
- [x] 3.3 Run the dry-run/import checks against the real NarutoLarp corpus and document the resulting rule inventory, version canon variants, validation-rule count, and campaign chapter format.

## 4. Compact entity creation

- [x] 4.1 Replace the entities page's always-expanded schema-form mapping with one New entity dropdown/disclosure that lists schema entity types and reveals only the selected existing form.
- [x] 4.2 Preserve the unpinned freeform path and existing schema-bound server action; add component/route tests for type selection, form reset, and unchanged authorization/validation.

## 5. Documentation and verification

- [x] 5.1 Update the chapter lifecycle, turn-loop, campaign-import, and schema-system documentation for timing, Quick Status, complete rules discovery, and compact entity creation.
- [x] 5.2 Run `openspec validate chapter-status-timing-and-import-polish --strict`, targeted tests, `npm test`, `npm run typecheck`, and `npm run build` from `apps/web`, plus the docs build; fix regressions attributable to this change.
- [ ] 5.3 Run the local Supabase RLS coverage/advisors after the migration and manually verify a generated chapter's closed Quick Status, timer/ETA, completed duration, imported NarutoLarp rules, and entity dropdown.
