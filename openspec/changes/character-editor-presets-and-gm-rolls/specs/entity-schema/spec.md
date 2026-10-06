## MODIFIED Requirements

### Requirement: Entity Schema definition
A universe version SHALL define an `entity_schema` describing one or more entity types, each with a label and a list of fields. Each field SHALL declare a `key` and a `type` drawn exclusively from the engine's primitive vocabulary (`string`, `text`, `enum`, `number`, `resource`, `capability_list`, `relationship_map`, `knowledge_set`, `standing_map`, `tag_list`, `reference`). The system MUST reject a schema containing any other type. A `capability_list` or `tag_list` field MAY additionally declare an optional `rollPool`: a list of free-text candidate values the field may be randomly filled from. `rollPool` is opaque to the engine — its entries are never validated against canon, interpreted, or branched on by field type or universe.

#### Scenario: Schema with only known primitives is accepted
- **WHEN** a universe version is saved with an `entity_schema` whose every field uses a type from the primitive vocabulary
- **THEN** the schema is persisted as part of that version

#### Scenario: Schema with an unknown field type is rejected
- **WHEN** a universe version is saved with a field whose `type` is not one of the engine's primitives
- **THEN** the system rejects the write with a validation error naming the offending field, and persists nothing

#### Scenario: Schema is data, not code
- **WHEN** two different universe versions define entirely different entity types and fields
- **THEN** both are stored and served by the same schema storage and retrieval code, with no code path that names either universe

#### Scenario: A capability_list or tag_list field may declare a roll pool
- **WHEN** a universe version's `entity_schema` includes a `capability_list` or `tag_list` field with a `rollPool` of one or more free-text values
- **THEN** the schema is persisted with that pool intact, and no other field type accepts a `rollPool`

### Requirement: Dynamic entity form rendering
The system SHALL render an entity edit form for a given entity type by walking its schema's field list and rendering one input component per field, selected by the field's declared type. No form component MUST reference a specific universe, genre, or media type. A `tag_list` field SHALL render as an add/remove list of individual tag values rather than a raw structured-text editor.

#### Scenario: Form renders from schema alone
- **WHEN** a user opens the edit form for an entity whose type has a defined schema
- **THEN** the form displays one input per schema field, using the input appropriate to that field's type (e.g. a select for `enum`, a gauge input for `resource`, a list editor for `capability_list`)

#### Scenario: Two structurally different schemas render correctly with the same code
- **WHEN** the form renderer is given entity types from two structurally incompatible universes
- **THEN** both render correctly using the same renderer component tree, with no universe-specific branch

#### Scenario: tag_list renders as chips, not raw structured text
- **WHEN** a form renders a `tag_list` field
- **THEN** the field shows its current values as individually removable items and an input to add a new one, rather than a JSON or other structured-text textarea

## ADDED Requirements

### Requirement: A field with a bounded set of possible values may be randomly filled
A schema field is **rollable** when it has a resolvable bound: an `enum`'s declared `values`, a `number`'s or `resource`'s declared numeric range, or a `capability_list`/`tag_list`'s declared `rollPool`. For a rollable field, the system SHALL offer a control that fills the field with a value chosen uniformly at random from that bound. A field with no resolvable bound (a `string`, `text`, `reference`, `relationship_map`, `knowledge_set`, `standing_map`, or a `capability_list`/`tag_list` with no declared `rollPool`) is not rollable, and no roll control SHALL be offered for it. Rolling SHALL NOT make a model call, incur cost, or write a `usage_log` row.

#### Scenario: Rolling an enum field
- **WHEN** a rollable `enum` field's roll control is used
- **THEN** the field is filled with one of the field's declared `values`, chosen at random

#### Scenario: Rolling a number or resource field
- **WHEN** a rollable `number` or `resource` field's roll control is used
- **THEN** the field is filled with an integer chosen at random within that field's declared bounds

#### Scenario: Rolling a field with a declared pool
- **WHEN** a `capability_list` or `tag_list` field with a `rollPool` has its roll control used
- **THEN** the field is filled with one value chosen at random from that field's `rollPool`

#### Scenario: A field with no bound is never offered a roll control
- **WHEN** a form renders a field with no `rollPool`, no `enum` values, and no numeric bounds
- **THEN** no roll control is shown for that field

#### Scenario: Rolling costs nothing
- **WHEN** any rollable field is rolled any number of times
- **THEN** no model call is made and no `usage_log` row is written for the roll itself
