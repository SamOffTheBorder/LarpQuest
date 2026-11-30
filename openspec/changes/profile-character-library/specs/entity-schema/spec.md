## ADDED Requirements

### Requirement: Character-like marker on entity types

An entity type definition SHALL accept an optional boolean `character_like`. Schemas that omit it MUST continue to parse unchanged.

#### Scenario: Marker accepted
- **WHEN** a schema type is declared with `character_like: true`
- **THEN** the schema parses and the flag is preserved

#### Scenario: Old schema parses
- **WHEN** a stored schema has no `character_like` anywhere
- **THEN** it parses without error

### Requirement: Schema seen by a story includes base fields

The schema used by every reader in a story, including entity validation, rendering, generation, extraction, the validator context and dice, SHALL include the base character fields on every character-like type, without changing the stored version.

#### Scenario: Validation accepts base data
- **WHEN** an entity of a character-like type is created with an `ambitions` value
- **THEN** validation against the pinned schema succeeds even if the stored version never listed `ambitions`

#### Scenario: Extraction and validator context include base fields
- **WHEN** the universe context is loaded for generation, extraction and validation of a story pinned to an old version
- **THEN** the character-like types in that context include the base fields

#### Scenario: Dice reads the merged schema
- **WHEN** dice resolution reads the story's entity schema
- **THEN** it receives the merged schema
