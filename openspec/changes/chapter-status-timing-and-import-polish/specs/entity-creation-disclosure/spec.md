## ADDED Requirements

### Requirement: Compact entity-creation type picker
The entities page SHALL present one compact New entity control rather than rendering every schema type's creation form at once. A schema-backed story MUST offer every type declared by its pinned entity schema; choosing a type MUST reveal only that type's schema-driven form.

#### Scenario: Multiple entity types remain available
- **WHEN** a pinned schema defines character, location, and faction types
- **THEN** the New entity control offers all three labels and no creation form is expanded before a type is selected

#### Scenario: Selected type uses its schema
- **WHEN** a user selects the location type
- **THEN** the revealed creation form contains the location type's schema-defined fields and submits that selected type

#### Scenario: Unpinned story
- **WHEN** a story has no pinned universe schema
- **THEN** the same compact creation control reveals the existing freeform entity form

