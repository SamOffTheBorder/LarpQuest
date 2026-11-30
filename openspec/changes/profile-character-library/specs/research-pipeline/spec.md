## ADDED Requirements

### Requirement: Schema derivation accounts for base fields

The schema-derivation prompt SHALL state that the base character fields already exist, instruct the model not to redefine them, MUST NOT instruct the model to define a `backstory` field itself, and SHALL require `character_like: true` on character and NPC types. The derived result MUST be merged with the base fields before publication, and merge notes MUST be shown in the schema section of the research review page, computed from the draft's derived schema with the same merge function publication uses and stored nowhere.

#### Scenario: Prompt lists base keys
- **WHEN** the derivation prompt is built
- **THEN** it names every base key and the `character_like` requirement, and has no instruction to define `backstory`

#### Scenario: Published schema contains base fields
- **WHEN** a draft is published
- **THEN** the stored schema includes the base fields on each character-like type

#### Scenario: Clash surfaced
- **WHEN** a derived field clashes with a base key at a different type
- **THEN** a merge note appears in the review output

### Requirement: Derived progression model is a registered slug

The derivation result's `progression_model` SHALL be checked against `registeredProgressionModels()`, and the derivation prompt MUST build its slug list from that registry. An unknown slug MUST fail the parse, receive the single retry with the error appended, and then raise a typed error. The base-only model is `none`.

#### Scenario: Prompt slugs come from the registry
- **WHEN** the derivation prompt is built
- **THEN** its progression slug list equals the registered slugs

#### Scenario: Unknown slug retried then rejected
- **WHEN** a derivation returns an unregistered progression slug twice
- **THEN** the parse fails after one retry and a typed error is raised

#### Scenario: Registered slug accepted
- **WHEN** a derivation returns `gated_capability_ladder`
- **THEN** the result parses
