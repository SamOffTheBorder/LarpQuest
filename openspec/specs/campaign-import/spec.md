# campaign-import Specification

## Purpose
TBD - created by archiving change import-markdown-campaign. Update Purpose after archive.
## Requirements
### Requirement: Dry-run report before any write
The system SHALL support running the campaign importer in a read-only
dry-run mode that parses a campaign folder and reports chapter count,
entities discovered, and any parse issues, without writing to `entities`,
`entity_history`, `chapters`, `universes`, or `universe_versions`.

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

### Requirement: Owner-only invocation
The campaign importer SHALL be invocable only by an authenticated user
acting as the intended owner of the resulting story and universe. It MUST
NOT be reachable as an unauthenticated or public endpoint.

#### Scenario: Authenticated owner runs the import
- **WHEN** an authenticated user invokes the importer against a campaign
  folder
- **THEN** the resulting story, universe, and universe version are owned by
  that user

#### Scenario: Unauthenticated invocation rejected
- **WHEN** the importer is invoked with no authenticated user context
- **THEN** the system rejects the request and writes nothing

### Requirement: Universe and version created from campaign rules
The importer SHALL create a `universes` row and an initial published `universe_versions` row from a campaign folder's universe/progression rule files, whose `entity_schema` and `progression_model`/`progression_config` are derived from those files. The created version MUST follow the same immutability and versioning rules as any other universe created through `universe-versioning`.

#### Scenario: Entity schema derived from character sheet fields
- **WHEN** the importer parses the campaign's character-sheet template and
  rule files
- **THEN** the created `universe_versions` row's `entity_schema` uses only
  fields drawn from the engine's primitive vocabulary, mapping each
  campaign concept (e.g. a resource pool, a capability table with per-item
  status, a relationship list) to the corresponding primitive type

#### Scenario: Imported universe is versioned like any other
- **WHEN** the created universe's owner later edits its schema or
  progression config
- **THEN** a new `universe_versions` row is created with an incremented
  version number, and the version created by import remains unchanged,
  exactly as `universe-versioning` already requires

### Requirement: Entities seeded from character sheets
The importer SHALL create one `entities` row per character sheet in the
campaign folder, with `data` populated from that sheet and validated
against the universe version's `entity_schema` created in the same import.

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

### Requirement: Chapters backfilled in chronological order
The importer SHALL create one `chapters` row per parsed chapter from the
campaign's transcript file, in ascending chapter order, with `prose` set to
the chapter's narrative content and `turn_number` set to its sequence
position.

#### Scenario: Chapters are created in order with sequential turn numbers
- **WHEN** the importer processes a transcript containing N sequentially
  numbered chapters
- **THEN** N `chapters` rows are created with `turn_number` values
  reflecting their chapter order

#### Scenario: Mid-chapter combat pause is not treated as an error
- **WHEN** a chapter's content contains a mid-chapter combat-pause marker
  splitting a fight's resolution across chapter boundaries
- **THEN** the chapter is still parsed and imported as a single ordinary
  chapter, with no special error state raised for the pause marker

### Requirement: Entity history replayed chronologically, not bulk-loaded
The importer SHALL reconstruct `entity_history` by parsing each chapter's
structured status information into diffs and applying them in chapter
order, through the same diff-application path (and the same stale-diff
rejection rule) that `entity-state` already specifies for any other diff
application — not as a single synthetic bulk-state row per entity.

#### Scenario: Diffs apply cleanly when parsed status is internally consistent
- **WHEN** a chapter's parsed status diff's `from` value matches the
  entity's state as of the prior imported chapter
- **THEN** the diff is applied and an `entity_history` row is written
  referencing that chapter, exactly as a live-generated diff would be

#### Scenario: Inconsistent source data surfaces as a conflict, not a silent overwrite
- **WHEN** a chapter's parsed status diff's `from` value does not match the
  entity's state as of the prior imported chapter (reflecting an
  inconsistency already present in the source material)
- **THEN** the system rejects that diff and records it as conflicted for
  the owner's review, rather than forcing the value or overwriting silently

### Requirement: Import is repeatable without duplicating a prior run
The system MUST NOT create duplicate universes, entities, or chapters when
the importer is re-run against the same campaign folder targeting a story
that already resulted from a prior import of that folder.

#### Scenario: Re-import into a new story is unaffected
- **WHEN** the owner runs the importer again targeting a new, empty story
- **THEN** a fresh universe, entities, and chapters are created, independent
  of any earlier import

#### Scenario: Re-import against an already-imported story is rejected
- **WHEN** the owner runs the importer again targeting a story that already
  has chapters from a prior import of the same folder
- **THEN** the system rejects the run rather than appending a second,
  duplicate copy of the campaign's chapters and entities

