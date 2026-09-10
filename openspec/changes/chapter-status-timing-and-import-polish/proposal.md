## Why

Chapter cards currently make readers reconstruct the latest state from prose or the entity directory, while generation offers only a static writing message with no sense of elapsed time or likely completion. The NarutoLarp importer also creates a universe without importing its complete rule set, and the entities page spends too much space on always-open creation forms.

## What Changes

- Add a collapsed-by-default Quick Status panel at the top of every generated chapter. It summarizes every player-controlled entity and any additional entity relevant to that chapter, using the structured story state rather than narrating a Naruto-specific status format.
- Add live chapter-generation elapsed time and an explicitly labelled estimated remaining time, then retain the completed narrator-generation duration on the published chapter for later display.
- Complete campaign-rule import: the import CLI reads every Markdown rule file under a campaign's `rules/` directory, preserves it in the imported canon bible, and derives the reviewed validation-rule set from the complete source corpus. The NarutoLarp import therefore includes `chakra-tracking.md` as well as universe, house, and progression rules.
- Replace the always-expanded schema entity-creation forms with a single, compact “New entity” control that lets the user choose an entity type and opens only that type's form.

## Capabilities

### New Capabilities

- `chapter-quick-status`: A collapsed, structured status summary on a chapter that includes player-controlled entities and chapter-relevant entities.
- `chapter-generation-progress`: Live elapsed/estimated generation timing and durable completed narrator-generation duration for a published chapter.
- `entity-creation-disclosure`: A compact entity-type picker and disclosure-based creation surface for schema-backed stories.

### Modified Capabilities

- `campaign-import`: Import the complete campaign rules corpus into canon-bible source material and derive validation rules from all supported rule files.
- `turn-loop`: Record a narrator generation attempt's elapsed duration when its chapter is published, without changing the established generation, validation, publication, or extraction order.
- `entity-schema`: Schema-backed entity creation remains schema-driven while its type selection and form visibility move behind one compact creation control.

## Impact

- `apps/web/src/app/stories/[storyId]/` chapter cards, SSE generation route, and turn panel; reusable chapter-status and timing components.
- `apps/web/src/lib/engine/chapters.ts`, `turns.ts`, the generated Supabase types, and a migration extending `chapters` with the completed narrator duration. Existing chapter RLS remains member-gated.
- `apps/web/src/lib/import/`, its tests, and `apps/web/scripts/run-import.ts`; the existing `campaign-chapter-format` change's canon-bible enrichment is completed rather than replaced.
- `apps/web/src/app/stories/[storyId]/entities/` and the entity-schema docs/tests.
- Phase: **Phase 8 (Polish)**. This improves existing Phase 1, 2, 3, 5, and 7 surfaces without introducing a later-phase mechanic or a genre/universe/media-type conditional.

## Non-goals

- No Naruto-specific field names, entity identifiers, or display branches in engine or UI code.
- No change to entity extraction, entity-history semantics, validation/gatekeeper decisions, or the rule-engine's enforcement behavior.
- No promise of an exact completion time: the estimate is advisory and is clearly presented as such.
- No automatic re-import or mutation of an already imported campaign; the importer remains intentionally repeatable only through a new, empty target story.
- No change to who may create entities or to schema validation of entity data.
