## MODIFIED Requirements

### Requirement: Dry-run report before any write
The system SHALL support running the campaign importer in a read-only
dry-run mode that parses a campaign folder and reports chapter count,
entities discovered — including entities extracted from NPC, faction, and
location source files, entities skipped as reference or placeholder content,
and entities skipped as duplicates of a character sheet — and any parse
issues, without writing to `entities`, `entity_history`, `chapters`,
`universes`, or `universe_versions`.

#### Scenario: Dry run touches no tables
- **WHEN** the importer is invoked in dry-run mode against a campaign folder
- **THEN** it produces a report of parsed chapters and entities and performs
  no insert or update against any story-scoped table

#### Scenario: Dry run surfaces unparseable chapters
- **WHEN** a chapter in the source file does not match the expected
  chapter-boundary or STATUS-table shape
- **THEN** the dry-run report names that chapter number as unparseable
  rather than silently skipping it or guessing its content

#### Scenario: Dry run surfaces retcon and provisional markers
- **WHEN** a chapter contains struck-through retcon text or a
  `⚠ PROVISIONAL`/`🔒 LOCKED` marker
- **THEN** the dry-run report names that chapter number and marker type, in
  addition to proceeding with the non-struck-through / locked text as the
  parsed result

#### Scenario: Dry run lists non-character entities and what was skipped
- **WHEN** the importer runs in dry-run mode against a campaign folder whose
  NPC / faction / location files contain named entities, reference-only
  sections, placeholder rows, and rows cross-referencing a character sheet
- **THEN** the report lists each extracted non-character entity with its
  mapped type, and separately lists the sections/rows skipped as
  reference-or-placeholder and the rows skipped as character-sheet
  duplicates

### Requirement: Entities seeded from character sheets
The importer SHALL create one `entities` row per character sheet in the
campaign folder, with `data` populated from that sheet and validated
against the universe version's `entity_schema` created in the same import.

In addition, the importer SHALL extract named entities from the campaign
folder's NPC source files (`entities/npcs/*.md`), faction source file
(`entities/factions.md`), and location source file
(`entities/locations.md`), and create one `entities` row per extracted
entity. Extraction is deterministic (no model call) and recognizes two
structures: a sub-section whose heading names an entity with a role suffix
(e.g. `### Rin Kaji — NPC genin, Konoha`), and a roster-table row whose
name cell holds a real name under a "characters created / introduced"
heading. A section or row that does not name an entity — a reference
section, a category header, or a placeholder row (`| — | … |`) — MUST NOT
produce an entity and remains available to the canon bible unchanged. An
extracted entity's type SHALL be assigned by a source-path dispatch table —
NPC files → `character`, faction file → `faction`, location file →
`location` — with no branch on genre, universe, or media type, and the
imported universe version's `entity_schema` SHALL define the `faction` and
`location` types it assigns, using only engine primitive field types. A
roster row that cross-references an existing character sheet (e.g. "Full
sheet: `../characters/<name>.md`") MUST NOT create a second entity for that
character. Name matching for dedup uses the same whitespace-bounded rule
the STATUS-row resolver uses.

#### Scenario: Character sheet becomes a valid entity
- **WHEN** the importer parses a character sheet matching the campaign's
  template
- **THEN** an `entities` row is created whose `data` validates against the
  imported universe version's schema for that entity's type

#### Scenario: Malformed character sheet rejected, not partially imported
- **WHEN** a character sheet's fields cannot be mapped to the schema's
  declared types
- **THEN** the importer reports the sheet as unparseable in the dry-run
  output and does not create a partial or invalid entity for it

#### Scenario: NPC sub-section becomes a character entity
- **WHEN** the importer parses `entities/npcs/cells.md` containing a
  `### Rin Kaji — NPC genin, Konoha` sub-section
- **THEN** an `entities` row of type `character` named "Rin Kaji" is created,
  with `data` drawn from that sub-section and validated against the imported
  schema

#### Scenario: Faction and location sources become faction and location entities
- **WHEN** the importer parses `entities/factions.md` and
  `entities/locations.md`
- **THEN** the named entities in each become `entities` rows typed `faction`
  and `location` respectively, and the imported `entity_schema` defines both
  types

#### Scenario: Reference section and placeholder row produce no entity
- **WHEN** an NPC/faction/location file contains a reference section (e.g. a
  tier guide or a historical-background section) or a placeholder roster row
  whose name cell is `—`
- **THEN** no `entities` row is created for it, and its text is still
  included in the canon bible as before

#### Scenario: Cross-referenced character sheet is not duplicated
- **WHEN** a roster row names a character and points at that character's full
  sheet under `entities/characters/`
- **THEN** the importer creates no second entity for that character; the
  character-sheet entity is the only one

### Requirement: Entity history replayed chronologically, not bulk-loaded
The importer SHALL reconstruct `entity_history` by parsing each chapter's
structured status information into diffs and applying them in chapter
order, resolving each STATUS row's character against every imported entity
— character sheets and extracted NPC / faction / location entities alike —
so a row naming a non-PC entity is applied rather than dropped as
unresolved.

#### Scenario: Diffs applied per chapter in order
- **WHEN** the importer replays N chapters of STATUS tables
- **THEN** each chapter's diffs are applied against the entity's then-current
  data in ascending chapter order, and `entity_history` reflects that
  sequence

#### Scenario: STATUS row naming an imported NPC resolves
- **WHEN** a chapter's STATUS table has a row whose character cell names an
  NPC that was extracted from an NPC source file
- **THEN** the row resolves to that entity and its diffs are applied, rather
  than being recorded as an unresolved row

### Requirement: Import is repeatable without duplicating a prior run
The importer SHALL be safe to re-run against a folder it has already
imported, and SHALL additionally support an **additive backfill** against a
story that was imported before this capability existed: extracting the
NPC / faction / location entities and repairing STATUS-row replay for them,
without creating a second copy of any entity that already exists and
without rewriting existing chapters or existing `entity_history` rows.

#### Scenario: Re-running the importer does not duplicate entities or chapters
- **WHEN** the importer runs a second time against the same campaign folder
  and target story
- **THEN** no duplicate `entities`, `chapters`, or `entity_history` rows are
  created for content already imported

#### Scenario: Additive backfill adds only the missing entities
- **WHEN** the additive backfill runs against a story imported before NPC /
  faction / location entities were supported
- **THEN** it creates entities only for named NPC / faction / location
  entities that do not already exist, appends any newly-resolvable STATUS
  history for them, and leaves every existing entity, chapter, and history
  row unchanged
