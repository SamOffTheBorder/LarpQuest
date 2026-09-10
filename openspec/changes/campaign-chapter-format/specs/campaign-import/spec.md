## MODIFIED Requirements

### Requirement: Universe and version created from campaign rules
The importer SHALL create a `universes` row and an initial published `universe_versions` row from a campaign folder's universe/progression rule files, whose `entity_schema` and `progression_model`/`progression_config` are derived from those files. The importer SHALL additionally populate the created version's canon-bible content and validation rules from the campaign's rules files (its universe canon, house rules, and progression rules), passing them through the same universe-version creation path every other universe uses, so the created version's canon-bible summary / rules-only variants and its `validation_rules` are non-empty. The deterministic parsers that read the campaign folder MUST remain free of AI calls; the only model step is the canon-bible compression that universe-version creation already performs for every universe. The created version MUST follow the same immutability and versioning rules as any other universe created through `universe-versioning`, and MUST set the resulting story's chapter format to `campaign` (per the `chapter-format` capability).

#### Scenario: Entity schema derived from character sheet fields
- **WHEN** the importer parses the campaign's character-sheet template and
  rule files
- **THEN** the created `universe_versions` row's `entity_schema` uses only
  fields drawn from the engine's primitive vocabulary, mapping each
  campaign concept (e.g. a resource pool, a capability table with per-item
  status, a relationship list) to the corresponding primitive type

#### Scenario: Canon bible and rules populated from the campaign's rules files
- **WHEN** the importer creates the universe version for a campaign whose folder contains universe-canon, house-rule, and progression-rule files
- **THEN** the created version's canon-bible summary / rules-only content is generated from those files (not left null) and its `validation_rules` array contains the campaign's house and progression rules

#### Scenario: Parsers stay AI-free
- **WHEN** the importer runs its dry-run report or parses chapters, character sheets, and status rows
- **THEN** no AI model is called for any of that parsing; the only model call in the whole import is the universe-version canon-bible compression

#### Scenario: Imported story uses the campaign chapter format
- **WHEN** the importer creates the story for a campaign import
- **THEN** the story's `turn_config.chapter_format` is set to `campaign`, so its future turns generate under the campaign chapter structure

#### Scenario: Imported universe is versioned like any other
- **WHEN** the created universe's owner later edits its schema or
  progression config
- **THEN** a new `universe_versions` row is created with an incremented
  version number, and the version created by import remains unchanged,
  exactly as `universe-versioning` already requires
