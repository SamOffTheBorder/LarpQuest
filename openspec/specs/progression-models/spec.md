# progression-models Specification

## Purpose

A dispatch-table-based resolution of universe progression semantics, mirroring the turn-mode dispatch pattern. Registers the `none` and `ability_unlock` progression models, and requires that the turn loop, entity write path, and context assembly run structurally incompatible universes without branching on universe, genre, or media type.
## Requirements
### Requirement: Progression model dispatch table
The engine SHALL resolve a universe version's progression semantics through a dispatch table keyed by a `progression_model` slug, mirroring the turn-mode dispatch pattern. Callers MUST resolve the model once and use what is returned; no caller MUST branch on the model's name.

#### Scenario: Registered model resolves
- **WHEN** the engine resolves a universe version whose `progression_model` is a registered slug
- **THEN** it receives the corresponding `ProgressionModel` implementation and calls its hooks without inspecting which slug it came from

#### Scenario: Unknown model rejected
- **WHEN** a universe version names a `progression_model` that is not registered
- **THEN** the system rejects the write (or, at resolution time, throws a typed error) rather than silently falling back to a default

#### Scenario: Adding a model is additive
- **WHEN** a new progression model is added to the dispatch table
- **THEN** no existing caller of `resolveProgressionModel` requires modification

### Requirement: `none` progression model
The system SHALL register a `none` progression model that applies no progression semantics: entity fields change only through direct edits or extraction, with no status-lifecycle enforcement.

#### Scenario: Universe with no progression concept
- **WHEN** a universe's `progression_model` is `none`
- **THEN** entities in that universe may be created and edited freely within their schema's type constraints, with no additional transition rules applied

### Requirement: `ability_unlock` progression model
The system SHALL register an `ability_unlock` progression model that governs `capability_list` fields, enforcing the status lifecycle `proposed → developing → available → mastered | lost | sealed` as the only allowed transitions.

#### Scenario: Valid status transition
- **WHEN** a capability in a `capability_list` field moves from `developing` to `available`
- **THEN** the transition is accepted and recorded via the standard entity_history mechanism

#### Scenario: Invalid status transition rejected
- **WHEN** a capability attempts to move from `proposed` directly to `mastered`, skipping the intermediate states
- **THEN** the system rejects the transition with a validation error and the capability's status is unchanged

#### Scenario: Terminal states
- **WHEN** a capability is in `mastered`, `lost`, or `sealed`
- **THEN** no further transition is accepted for that capability under the `ability_unlock` model

#### Scenario: Model applies only to capability_list fields
- **WHEN** an `ability_unlock` universe also has non-`capability_list` fields (e.g. a `resource` field for stamina)
- **THEN** the lifecycle enforcement applies only to the `capability_list` fields, and other fields are validated solely by their own primitive type rules

### Requirement: Structural proof of genre-agnostic dispatch
The engine's turn loop, entity write path, and context assembly MUST run both a universe using `ability_unlock` and a universe using `none` without any conditional branching on which universe, genre, or media type is active.

#### Scenario: Two structurally incompatible universes run on identical code
- **WHEN** a power-scaling universe (using `ability_unlock`, `capability_list`, and `resource` fields) and a non-combat social universe (using `none`, `knowledge_set`, and `relationship_map` fields) each run a full turn (submit → assemble → generate → publish → extract)
- **THEN** both complete successfully using the same turn loop, entity write path, and context assembly code, with no code path in the engine that names either universe, checks a genre tag, or special-cases a media type

### Requirement: `gated_capability_ladder` progression model
The system SHALL register a `gated_capability_ladder` progression model
(underscore-separated, matching the `none`/`ability_unlock` slug
convention) in the same dispatch table, mirroring the existing turn-mode
dispatch pattern. It governs `capability_list` fields, enforcing the status
lifecycle `theoretical → developing → mastered | lost` as the only allowed
transitions, and additionally requires that each transition name a cause
tag drawn from the universe version's `progression_config`-declared set of
allowed causes.

#### Scenario: Valid status transition with a declared cause
- **WHEN** a capability in a `capability_list` field moves from
  `theoretical` to `developing`, naming a cause tag present in the universe
  version's declared cause set
- **THEN** the transition is accepted and recorded via the standard
  entity_history mechanism

#### Scenario: Transition without a cause tag rejected
- **WHEN** a capability's status transition is submitted with no cause tag
- **THEN** the system rejects the transition with a validation error and the
  capability's status is unchanged

#### Scenario: Invalid status transition rejected
- **WHEN** a capability attempts to move from `theoretical` directly to
  `mastered`, skipping the intermediate `developing` state
- **THEN** the system rejects the transition with a validation error and the
  capability's status is unchanged

#### Scenario: Terminal states
- **WHEN** a capability is in `mastered` or `lost`
- **THEN** no further transition is accepted for that capability under the
  `gated_capability_ladder` model

#### Scenario: Model applies only to capability_list fields
- **WHEN** a `gated_capability_ladder` universe also has non-`capability_list`
  fields (e.g. a `resource` field for a chakra pool)
- **THEN** the lifecycle enforcement applies only to the `capability_list`
  fields, and other fields are validated solely by their own primitive type
  rules

#### Scenario: Adding this model does not affect existing callers
- **WHEN** `gated_capability_ladder` is added to the progression model
  dispatch table
- **THEN** no existing caller of `resolveProgressionModel` for a universe
  using `none` or `ability_unlock` requires modification

