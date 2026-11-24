## ADDED Requirements

### Requirement: Private material is never indexed
Private sheet values and private player notes MUST NOT be indexed or returned by story search. Moving a value from `entities.data` to protected private storage SHALL remove it from the entity's search vector.

#### Scenario: Moved value no longer found
- **WHEN** a member searches for a term that existed only in a value since moved to private storage
- **THEN** the entity is not returned for that term

#### Scenario: Note text not searchable
- **WHEN** a member searches for a term that appears only in a private note
- **THEN** no result is returned
