## ADDED Requirements

### Requirement: Field visibility
Every Entity Schema field primitive SHALL accept an optional `visibility` of `table` or `controller`, defaulting to `table` when omitted. Any other value MUST fail schema parsing. Visibility SHALL be schema data only; engine code MUST NOT name a field key, entity type, genre or universe to decide visibility.

#### Scenario: Omitted visibility
- **WHEN** a schema field has no `visibility`
- **THEN** it parses and is treated as `table`

#### Scenario: Unknown visibility
- **WHEN** a schema field has `visibility: "secret"`
- **THEN** schema parsing fails with a typed error

#### Scenario: Controller field routed
- **WHEN** an entity is saved with a value for a `controller` field
- **THEN** the value is written to protected private storage and not to `entities.data`
