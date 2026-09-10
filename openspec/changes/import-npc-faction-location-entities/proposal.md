## Why

The campaign importer only seeds entities from `entities/characters/*.md` — the PC sheets. Every NPC, faction, and location lives in `entities/npcs/*.md`, `entities/factions.md`, and `entities/locations.md` and is imported only as canon-bible prose, never as a tracked `entities` row. So an NPC the story leans on — Rin Kaji, defined in `entities/npcs/cells.md` as `### Rin Kaji — NPC genin, Konoha`, central to a sanctioned Sammy relationship arc and named in STATUS rows — has no entity to view, edit, track state on, or resolve an arc-plan character reference against. STATUS rows naming her are silently dropped as unresolved. This gap surfaces every time the story references a non-PC.

## What Changes

- **A new entity-block parser** reads `entities/npcs/*.md`, `entities/factions.md`, and `entities/locations.md` and extracts named entities from two shapes seen in the real files:
  - **`### Name — role` sub-sections** (cells.md: senseis, NPC genin) — prose body, sometimes a `| Field | Value |` identity table.
  - **roster-table rows** (`| Name | Role | Sex / Race / Hair | Status | Notes |`) under headings like "Original NPCs (this campaign)" / "Introduced in chapter N" in allies.md and antagonists.md.
- **A section/row is an entity only when it names one.** Reference sections ("Tier Guide", "History — The Great Shinobi Wars", "What 'roaming' means in practice", the "Five Great Shinobi Countries" category headers) and placeholder rows (`| — | — | … | None created yet. |`) are skipped and stay in the canon bible exactly as today. The heuristic: a `### ` heading with a `— role` / `- role` suffix, or a roster-table row whose Name cell is a real name (not `—`).
- **Type mapping via a dispatch table, no genre conditionals:** files under `entities/npcs/` → `character`; `entities/factions.md` → `faction`; `entities/locations.md` → `location`. The imported NarutoLarp universe schema gains `faction` and `location` entity types (a small `name` + `description` + `current_state_notes` shape) alongside `character`.
- **Dedup against character sheets and cross-references.** A roster row that points at a full sheet (`Full sheet: ../characters/ty.md`, `**Full sheet:** ../characters/ino.md`) is not re-created — the character-sheet import already made it. Name match is the same whitespace-bounded rule `resolveCharacterName` uses.
- **These entities join the STATUS-row replay.** `sheetNames` becomes `entityNames` (all imported entity names), so a STATUS row naming "Rin" resolves and her history replays like a PC's.
- **The dry-run report lists them** — NPC/faction/location entities found, entities skipped as reference/placeholder, entities skipped as duplicates of a character sheet — so a run is reviewable before it writes.
- **A backfill for the already-imported live NarutoLarp story:** a one-shot script/migration that runs just the new entity-extraction + STATUS-replay-repair against the existing story, additively (no duplicate of an existing entity, append-only history), since a full re-import is not wanted.

Non-goals: no change to how PC character sheets, chapters, universe rules, or the canon bible are built; no model call in extraction (deterministic parse only); no attempt to import unnamed one-off NPCs ("Night-watch chūnin (unnamed)", "Filed-headband rogues") as entities — they stay canon-bible prose; no relationship-graph wiring between the new entities.

## Capabilities

### New Capabilities
<!-- none -->

### Modified Capabilities
- `campaign-import`: entities are seeded from NPC / faction / location source files as well as character sheets; the imported universe schema gains `faction` and `location` entity types (engine primitives only); the dry-run report and STATUS-row replay cover the new entities; a documented additive backfill path for an already-imported story.

(`entity-schema` is unchanged — it already allows a universe version to define more than one entity type; this change only adds two to what the importer generates.)

## Impact

- **New:** `apps/web/src/lib/import/entity-block-parser.ts` (`### Name — role` and roster-table extraction, reference/placeholder rejection, `../characters/*.md` cross-ref detection) + tests against the real files.
- **`apps/web/src/lib/import/campaign-folder.ts`:** also collect `entities/npcs/*.md`, `entities/factions.md`, `entities/locations.md` into a new `entitySources` field on `CampaignFolderContents`.
- **`apps/web/src/lib/import/campaign-importer.ts`:** after seeding character-sheet entities, parse `entitySources`, dedup, `createEntity` per new entity with its mapped type; rename `sheetNames` → `entityNames` in the replay so all entities resolve STATUS rows.
- **`apps/web/src/lib/import/universe-builder.ts`:** `buildNarutoLarpEntitySchema()` adds `faction` and `location` `entity_types`.
- **`apps/web/src/lib/import/dry-run-report.ts`:** new report sections for extracted / skipped / deduped non-character entities.
- **New:** `apps/web/scripts/backfill-npc-entities.ts` (additive backfill for a live story) + a note in the runbook.
- **Docs:** `docs/docs/architecture/` campaign-import page — the NPC/faction/location entity pass, the name-vs-reference heuristic, the backfill.
- **Ordering:** independent of the arc-plan changes; can land anytime. (Once it lands, arc-plan `characters` references like "Rin" resolve to a real entity, which is a nice knock-on, not a dependency.)
