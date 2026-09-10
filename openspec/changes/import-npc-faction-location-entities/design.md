## Context

`campaign-folder.ts:76-80` builds `characterSheets` by filtering read files to `entities/characters/*.md` minus `_TEMPLATE.md`. `campaign-importer.ts:231-256` parses each with `parseCharacterSheet` → `toEntityData` → `createEntity(type: 'character')`, records `sheetNames`, then `buildChapterDiffs` resolves each STATUS row's `character` cell against `sheetNames` via `resolveCharacterName` (exact or whitespace-bounded prefix), dropping unmatched rows into `unresolvedRows`. `universe-builder.ts:77-81` defines exactly one entity type, `character`, with a fixed field list; `dry-run-report.ts` reports only character sheets.

The real non-PC files (`entities/npcs/{allies,antagonists,cells}.md`, `entities/factions.md`, `entities/locations.md`) mix:
- **Named entities as `### Name — role` sub-sections** — `cells.md`: `### Rin Kaji — NPC genin, Konoha`, `### Hoshiko Amagai — jōnin sensei, Konoha`, plus Jūzō, Kanna, the Kumo genin. Prose bullets; some carry a `| Field | Value |` identity table (Sex/Race/Skin tone/Hair/Age/Rank).
- **Named entities as roster-table rows** — `allies.md` / `antagonists.md`: `| Name | Role | Sex / Race / Hair | Status | Notes |` under `## Original NPCs (this campaign)`, `**Created in chapter 1 …**`, `**Introduced in chapter N:**`. Rows: Ty (→ full sheet), Hoshiko, Rin, Jūzō, …, Reiko, Ino (→ full sheet), Yuriko, Renga, Amaya, plus unnamed multi-entity rows ("Filed-headband rogues (unnamed, 3 groups)").
- **Reference sections, not entities** — `## Tier Guide — What a Genin Team Can Actually Face`, `## History — The Great Shinobi Wars`, `### What "roaming" means in practice`, `## The Five Great Shinobi Countries` (a category), `### Land of Fire (Hi no Kuni) — Konohagakure` (arguably an entity — a place).
- **Placeholder rows** — `| — | — | — | — | None created yet. |`.

Constraints (CLAUDE.md): no genre/universe/media-type conditionals in engine code — type assignment goes through a dispatch table keyed on source path; deterministic parse, no model call; every entity `data` validates against the pinned schema; every state change writes `entity_history`; the backfill must be additive (append-only, no destructive re-import).

## Goals / Non-Goals

**Goals:**
- Every *named* NPC, faction, and location in the campaign folder becomes a tracked `entities` row of the right type.
- Reference/category/placeholder content produces no junk entities and still reaches the canon bible unchanged.
- STATUS rows naming a non-PC resolve and replay instead of being dropped.
- The already-imported live NarutoLarp story is fixed additively, without a re-import.
- The dry-run report shows what will be created, skipped, and deduped.

**Non-Goals:**
- No model call anywhere in extraction.
- No import of unnamed one-off NPCs ("Night-watch chūnin (unnamed)", "Filed-headband rogues") as entities — canon-bible prose only.
- No relationship-graph wiring between the new entities.
- No change to PC character-sheet parsing, chapter parsing, universe-rule building, or canon-bible assembly.
- Not trying to perfectly structure NPC `data` — a `name` + `description` (+ identity fields when a table is present) is enough; the rich text stays in `description`.

## Decisions

### D1. A new `entity-block-parser.ts`, two extraction strategies, one reject filter

`extractEntityBlocks(markdown, sourcePath): { entities: ParsedEntityBlock[]; skipped: SkippedBlock[] }`.

**Strategy A — heading sub-sections.** Split the file on `^### ` (and `^## ` where the file uses `##` for named entities — locations.md). A heading is an **entity heading** when it matches `^<Name>\s+[—-]\s+<role>$` where `<Name>` is a proper-noun-ish phrase (`/^[A-Z][\p{L}'.-]*(\s+[A-Z][\p{L}'.-]*)*/u`, allowing the CJK/macron names in these files) OR the section body contains a `| Field | Value |` identity table. Everything else under that split is a `SkippedBlock` with reason `reference`.

**Strategy B — roster tables.** Within a file, find GFM tables whose header row is (case-insensitively, order-insensitively) a superset of `{name, role}` and typically also `{status, notes}` and a `sex / race / hair` column. For each body row: the **Name cell** stripped of `**…**` is the entity name; a cell of `—` / empty → `SkippedBlock` reason `placeholder`; a Notes/any cell containing `../characters/<slug>.md` → `SkippedBlock` reason `character-sheet-cross-reference` (carry the slug). A row whose Name cell names multiple entities ("(unnamed, 3 groups)", parenthetical "(unnamed)") → `SkippedBlock` reason `unnamed-or-multiple`.

**Merge.** A name found by both strategies (Rin: `### Rin Kaji` in cells.md *and* a roster row in allies.md) is one entity — prefer the sub-section body as `description`, union any identity fields. Dedup key: normalized name (`resolveCharacterName`-style).

`ParsedEntityBlock = { name; sourcePath; description: string; identity?: Record<string,string>; firstChapter?: number }` (`firstChapter` parsed from an "Introduced in chapter N" heading, for ordering only — not required).

### D2. Type by source-path dispatch table

```
const ENTITY_TYPE_BY_SOURCE_DIR: Record<string, 'character' | 'faction' | 'location'> = {
  'entities/npcs/': 'character',
  'entities/factions.md': 'faction',
  'entities/locations.md': 'location',
};
```

`entityTypeForSource(path)` longest-prefix-matches. No other branch. An NPC (a person) is a `character`; the schema's `character` type already fits a sparse NPC (`name`, `description`, optional identity strings, everything else absent/nullable).

### D3. `faction` and `location` entity types in the imported schema

`buildNarutoLarpEntitySchema()` gains:

```
faction:  { label: 'Faction',  fields: [
  { key: 'description', label: 'Description', type: 'text' },
  { key: 'current_state_notes', label: 'Current State', type: 'text' },
] },
location: { label: 'Location', fields: [ …same two… ] },
```

Both use only primitives already in the vocabulary. `character` is unchanged; a sparse NPC just leaves most fields unset (the schema's fields are individually optional — confirm and, if not, this change makes the NPC-relevant ones optional, which does not affect PC validation since PCs still populate them).

### D4. `campaign-folder.ts` → `entitySources`

Add `entitySources: Record<string, string>` to `CampaignFolderContents` / `CampaignFolderImportContents`: every read file whose path is `entities/npcs/*.md`, `entities/factions.md`, or `entities/locations.md`, keyed by campaign-root-relative path. `readCampaignFolder` populates it from the same `allFiles` map it already builds.

### D5. `campaign-importer.ts` wiring

After the character-sheet loop (line ~256):

1. `const blocks = Object.entries(contents.entitySources).flatMap(([path, md]) => extractEntityBlocks(md, path).entities)`.
2. Dedup: drop any block whose normalized name already has an entity (from a character sheet or an earlier block); drop any `character-sheet-cross-reference` skip.
3. For each surviving block: `createEntity(storyId, ownerId, { type: entityTypeForSource(block.sourcePath), name: block.name, data: entityBlockToData(block) })`; register in `state.dataByEntityId` / `state.entityIdByName` / `entityIds`.
4. Rename `sheetNames` → `entityNames` = `[...state.entityIdByName.keys()]`; pass that everywhere `sheetNames` went (`buildChapterDiffs`, `resolveCharacterName`). The replay now resolves NPC STATUS rows.

`entityBlockToData(block)`: `{ description: block.description }` plus, when `block.identity` present, the string fields the type declares (`current_state_notes` left unset). Validates against the pinned schema; a block that cannot validate is reported (dry-run) / skipped (live), never partially created — same contract as a malformed character sheet.

### D6. Dry-run report additions

`buildDryRunReport` gains `nonCharacterEntities: { name; type; sourcePath }[]`, `skippedBlocks: { name?; sourcePath; reason }[]` (reason ∈ `reference | placeholder | character-sheet-cross-reference | unnamed-or-multiple | unparseable`). The text renderer prints counts + a line per item, after the character-sheet section.

### D7. Additive backfill script

`apps/web/scripts/backfill-npc-entities.ts <campaignFolder> <storyId>`:
1. `readCampaignFolder` → `entitySources`; `extractEntityBlocks` per file.
2. Load the story's existing entities (`listEntities`) → existing normalized-name set.
3. For each block not already an entity and not a `../characters/*` cross-ref: `createEntity` with the mapped type (the story's pinned universe version must already have `faction`/`location` in its schema — if it does not, the script **prints a required manual step**: publish a new universe version with the two types via the normal universe-versioning flow, then re-run. It does not silently mutate the pinned version.).
4. Re-run STATUS replay for **only the newly-created entities**: walk chapters in order, `buildChapterDiffs` with `entityNames` = new names only, `apply_entity_update` with `p_is_reversal=false` and the chapter id — appending history, touching no existing row.
5. Idempotent: a second run creates nothing and appends nothing.

Not a SQL migration — it needs `createEntity` / `apply_entity_update` and the parser, so it is a script in the same family as `run-import.ts` / `refresh-imported-characters.ts`.

## Risks / Trade-offs

- **[The name-vs-reference heuristic mis-classifies a section]** → Both directions are visible in the dry-run report (extracted list + skipped list with reasons) before any write; a wrong call is a one-line parser tweak against the committed real files, which the tests pin. Reference text is never *lost* — it stays in the canon bible regardless.
- **[`### Land of Fire — Konohagakure` under `## The Five Great Shinobi Countries`]** → It matches the entity-heading pattern (has a `—` suffix, names a place) so it becomes a `location` entity. That is correct — these are established places. The category header `## The Five Great Shinobi Countries` has no `—` suffix and no identity table → `reference`, skipped. Good.
- **[Sparse NPC `data` is mostly one `description` blob]** → Accepted (Non-goal). It is still a real, viewable, editable, trackable entity that STATUS rows resolve against — the actual gap. Structuring NPC mechanics is a later pass.
- **[Backfill needs a new universe version for `faction`/`location`]** → The live story's pinned version predates those types. The script refuses to mutate a pinned version (universe-versioning invariant) and instead names the manual step. NPC entities (type `character`) backfill with no version change; only faction/location need it.
- **[Renaming `sheetNames` → `entityNames` touches replay]** → Pure rename of a variable already threaded through `buildChapterDiffs`; existing chapters' PC rows resolve identically (same names still in the set). Covered by the existing replay tests plus a new NPC-row test.
- **[Two "Rin" style collisions across files]** → Dedup is normalized-name; the merge rule (D1) is deterministic and tested against the real cells.md/allies.md pair.

## Migration Plan

1. `entity-block-parser.ts` + tests against the committed `NarutoLarp/entities/**` files (extract Rin, the senseis, the roster NPCs; skip the tier guide, the history section, the placeholder row, the `../characters/*` cross-refs).
2. `universe-builder.ts`: add `faction` + `location` to `buildNarutoLarpEntitySchema()`; make the NPC-irrelevant `character` fields optional if they are not already.
3. `campaign-folder.ts`: collect `entitySources`.
4. `campaign-importer.ts`: parse + dedup + `createEntity` loop; `sheetNames` → `entityNames`.
5. `dry-run-report.ts` + its text renderer: the new sections.
6. `backfill-npc-entities.ts` + a runbook note.
7. Tests: parser unit tests; importer test that a dry run lists Rin as a `character` entity and skips the reference sections; replay test that a STATUS row naming "Rin" resolves; backfill idempotency test.
8. Docs: the campaign-import architecture page.
9. **Verify:** `apps/web` `npm test` / `typecheck` / `build`; docs build. Dry-run against `NarutoLarp/` shows Rin + the other named NPCs/factions/locations, the skipped reference sections, and Ty/Ino deduped. Run the backfill against the live NarutoLarp story; confirm a "Rin Kaji" `character` entity appears on the Entities page with history from the chapters that named her, and no existing entity/chapter/history row changed.
10. **Rollback:** revert the code. Entities the backfill created can be left (they are valid `entities` rows) or deleted by the owner; the appended `entity_history` rows are valid records. No schema/table change to revert beyond the imported-universe schema builder, which only affects *future* imports.

## Open Questions

- **Is `### Land of Fire (Hi no Kuni) — Konohagakure` one `location` entity, or should the parenthetical be split?** Treat the whole heading up to the `—` as the name ("Land of Fire (Hi no Kuni)"), or just "Land of Fire". Leaning "Land of Fire" (drop the parenthetical gloss into `description`). Settle in tasks against the real file.
- **Do faction rows like `## Konoha's Major Clans` → individual clan sub-entries exist, or is it one blob?** Depends on `factions.md`'s internal structure under that `##`; the parser's Strategy A split on `###` will pick up `### Clans this campaign has put in play` etc. — verify which of those are entities vs reference when implementing.
