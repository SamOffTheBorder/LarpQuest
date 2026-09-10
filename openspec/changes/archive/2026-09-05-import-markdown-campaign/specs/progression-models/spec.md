## ADDED Requirements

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
