## MODIFIED Requirements

### Requirement: Dynamic entity form rendering
The system SHALL render an entity edit form for a given entity type by walking its schema's field list and rendering one input component per field, selected by the field's declared type. No form component MUST reference a specific universe, genre, or media type. On the entities page, schema-backed creation MUST begin with one compact type-selection control and render the selected type's same schema-driven form only after that choice; it MUST NOT render every entity type's creation form simultaneously.

#### Scenario: Form renders from schema alone
- **WHEN** a user opens the edit form for an entity whose type has a defined schema
- **THEN** the form displays one input per schema field, using the input appropriate to that field's type (e.g. a select for `enum`, a gauge input for `resource`, a list editor for `capability_list`)

#### Scenario: Two structurally different schemas render correctly with the same code
- **WHEN** the form renderer is given entity types from two structurally incompatible universes
- **THEN** both render correctly using the same renderer component tree, with no universe-specific branch

#### Scenario: Creation type is selected before its form renders
- **WHEN** a user visits a schema-backed entities page with multiple entity types
- **THEN** the page presents one compact New entity type picker and renders only the selected type's schema-driven creation form

