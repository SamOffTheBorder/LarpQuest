## ADDED Requirements

### Requirement: NPC creation for new speakers
After a chapter is published, extraction SHALL create an NPC entity for each new named speaker and write an `entity_history` row.

#### Scenario: New named speaker
- **WHEN** a published chapter has dialogue from a name with no matching entity or alias
- **THEN** an NPC entity is created with a history row

#### Scenario: Existing speaker
- **WHEN** the name matches an entity name or alias
- **THEN** no entity is created

### Requirement: Publication is never blocked
Speaker extraction MUST NOT delay or reverse chapter publication.

#### Scenario: Extraction fails
- **WHEN** NPC creation throws
- **THEN** the chapter stays published and a retry is queued
