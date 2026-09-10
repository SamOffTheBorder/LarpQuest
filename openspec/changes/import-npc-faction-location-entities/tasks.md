## 1. Entity-block parser

- [x] 1.1 New `apps/web/src/lib/import/entity-block-parser.ts`: `ParsedEntityBlock` (`name`, `sourcePath`, `description`, `identity?`, `firstChapter?`), `SkippedBlock` (`name?`, `sourcePath`, `reason`), `extractEntityBlocks(markdown, sourcePath): { entities: ParsedEntityBlock[]; skipped: SkippedBlock[] }`.
- [x] 1.2 Strategy A — heading sub-sections: split on `^#{2,3} `; a heading is an entity when it matches `^<Name>\s+[—-]\s+<role>` (Name = capitalised words, allow macron/CJK glyphs) OR its body has a `| Field | Value |` table. Non-entity headings → `skipped` reason `reference`. Body becomes `description`; identity table → `identity` map.
- [x] 1.3 Strategy B — roster tables: find GFM tables whose header row ⊇ `{name, role}`. Per body row: strip `**…**` from the name cell; `—`/empty → `skipped` `placeholder`; a cell containing `../characters/<slug>.md` → `skipped` `character-sheet-cross-reference` (carry slug); a name with `(unnamed…)` / "(N groups)" → `skipped` `unnamed-or-multiple`; else `ParsedEntityBlock` (`description` = the Role + Notes cells joined).
- [x] 1.4 Merge: a name found by both strategies is one block — sub-section `description` wins, `identity` fields unioned. Dedup key = normalized name (reuse the whitespace-bounded normalization from `resolveCharacterName`; extract a shared `normalizeEntityName` if needed).
- [x] 1.5 `firstChapter`: when a block sits under an "Introduced in chapter N" / "Created in chapter N" heading, parse `N`.
- [x] 1.6 Unit tests against the committed real files: from `entities/npcs/cells.md` extract "Rin Kaji" (type-agnostic here), "Hoshiko Amagai", "Jūzō Mikazuki", "Kanna Suiren", the two Kumo genin; skip `## Cross-Cell Notes for the GM`. From `entities/npcs/antagonists.md` skip `## Tier Guide …` and the `| — | … | None created yet. |` row. From `entities/npcs/allies.md` skip the `../characters/ty.md` and `../characters/ino.md` rows as `character-sheet-cross-reference`; extract Reiko, Yuriko, Renga, Amaya. From `entities/factions.md` / `entities/locations.md` extract the named factions/places, skip category headers and history sections.

## 2. Imported universe schema — faction + location types

- [x] 2.1 `apps/web/src/lib/import/universe-builder.ts` `buildNarutoLarpEntitySchema()`: add `faction` and `location` `entity_types`, each `{ label, fields: [{key:'description',type:'text'}, {key:'current_state_notes',type:'text'}] }`.
- [x] 2.2 Confirm the `character` type's fields are individually optional in `buildEntityDataValidator`; if a sparse NPC (`{description}` only) fails validation, make the PC-only fields optional (PCs still populate them, so no PC regression). Add a test: `{ description: 'x' }` validates as a `character`.

## 3. Campaign folder — entitySources

- [x] 3.1 `apps/web/src/lib/import/campaign-folder.ts`: add `entitySources: Record<string, string>` to `CampaignFolderContents` and `CampaignFolderImportContents`; populate from the read-files map for paths `entities/npcs/*.md`, `entities/factions.md`, `entities/locations.md` (root-relative keys).
- [x] 3.2 `campaign-importer.ts` `CampaignFolderContents` interface: add the same `entitySources` field.

## 4. Importer — seed NPC/faction/location entities + replay

- [x] 4.1 `campaign-importer.ts`: after the character-sheet seeding loop, parse `entitySources` with `extractEntityBlocks`.
- [x] 4.2 Dedup: skip a block whose normalized name already maps to an entity (character sheet or earlier block); cross-reference rows are parser skips.
- [x] 4.3 `entityTypeForSource(path)` via `ENTITY_TYPE_BY_SOURCE_DIR` longest-prefix dispatch.
- [x] 4.4 `entityBlockToData(block, type)` builds sparse data, reports dry-run schema failures as `unparseable`, and preflights live blocks before writes.
- [x] 4.5 `createEntity` per surviving block; register in replay state and `entityIds`.
- [x] 4.6 Rename `sheetNames` → `entityNames` through chapter replay and STATUS resolution.
- [x] 4.7 Importer regression tests cover a dry-run Rin entity and a STATUS row naming "Rin" resolving to its imported entity.

## 5. Dry-run report

- [x] 5.1 `dry-run-report.ts` accepts `entitySources` and reports extracted/skipped blocks.
- [x] 5.2 The text renderer prints non-character entities and skipped blocks after character sheets.
- [x] 5.3 `scripts/dry-run-import.ts` reads and passes all entity sources.
- [x] 5.4 Report tests cover Rin as `character` and Ty as a character-sheet cross-reference; parser tests cover tier-guide/placeholder skips.

## 6. Additive backfill script

- [x] 6.1 New `apps/web/scripts/backfill-npc-entities.ts <campaignFolder> <storyId>` reads `entitySources`, parses blocks, and lists existing entities.
- [x] 6.2 Backfill checks pinned schema support, prints the immutable-version manual step when a type is unavailable, and never mutates a pinned version.
- [x] 6.3 `createEntity` per new block with the mapped type.
- [x] 6.4 STATUS replay walks chapters ascending and appends updates only for new entities.
- [ ] 6.5 Idempotent: a second run creates and appends nothing. Test with a fixture story.
- [x] 6.6 Runbook note added to the campaign-import docs and script header.

## 7. Docs & verification

- [x] 7.1 Campaign-import architecture page added; docs build passes.
- [x] 7.2 From `apps/web`: `npm test`, `npm run typecheck`, and `npm run build` pass.
- [x] 7.3 Dry-run against the real NarutoLarp folder completes and classifies extracted/skipped entities and character-sheet references.
- [ ] 7.4 Run `backfill-npc-entities.ts` against the live local NarutoLarp story: a "Rin Kaji" `character` entity appears on the Entities page, with `entity_history` from the chapters that named her; no existing entity, chapter, or history row changed; a second run is a no-op.
- [x] 7.5 `openspec validate import-npc-faction-location-entities` passes; archive remains post-merge.
