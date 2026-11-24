## ADDED Requirements

### Requirement: Tier pickers first, author tier as one control

The model settings page SHALL show the five tier pickers first, with the author tier as one control covering `premise`, `character_designer`, `world_builder`, `arc_planner` and `researcher`. The per-role pickers MUST sit in a collapsed Advanced section that shows how many role overrides are set.

#### Scenario: Owner sets the author tier

- **WHEN** an owner picks a model for the author tier with no per-role overrides
- **THEN** all five author roles resolve to that model

#### Scenario: Override count shown

- **WHEN** a story has an explicit model for `researcher`
- **THEN** the collapsed Advanced section shows one override

### Requirement: Role ids stay for every call and log

The presentation change MUST NOT rename or merge role ids. Each model call SHALL still declare its own role, and `usage_log.role` SHALL record that role.

#### Scenario: Usage logging unchanged

- **WHEN** the arc planner runs after the author tier is set
- **THEN** its usage row records role `arc_planner`

### Requirement: New pass switches appear in Settings

Pass options SHALL include selects for `validator_rules`, `retrieval`, `moderation` and `post_publish` next to the existing pass selects. Only owners and GMs MAY change them. Choosing a default value SHALL remove the key, except for `retrieval`, which is always stored explicitly.

#### Scenario: Player cannot change passes

- **WHEN** a player submits a pass change
- **THEN** the action is refused and `model_config` is unchanged

#### Scenario: Retrieval stored explicitly

- **WHEN** an owner selects `vector` retrieval
- **THEN** `passes.retrieval` is stored as `vector`
