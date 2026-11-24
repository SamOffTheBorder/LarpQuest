## ADDED Requirements

### Requirement: Code checks are dispatched by rule id

The system SHALL provide a code checker for `standard.dead_entity_acts`, `standard.destroyed_stays_destroyed` and `standard.capability_gating` through a dispatch table keyed by rule id. It MUST run only for rules returned by `applicableRules` for the story, and it MUST NOT branch on genre, universe or media type. A rule with no table entry SHALL stay model-only.

#### Scenario: Research rule has no checker

- **WHEN** a story's applicable rules include a universe research rule with no code-check entry
- **THEN** no code finding is produced for that rule and the validator judges it as before

#### Scenario: Rule not applicable

- **WHEN** `standard.capability_gating` does not apply because the story's progression model is not `ability_unlock`
- **THEN** the capability checker is not run

### Requirement: Status vocabulary comes from data

Terminal and destroyed entity status terms SHALL come from a rule-pack data table. Capability usability SHALL come from a `usableStatuses` field on the progression-model registry. Matching MUST compare whole status values case-insensitively and MUST NOT match substrings of prose.

#### Scenario: Dead entity acts

- **WHEN** a submission's acting entity has a `status` field equal to a terminal term in the data table
- **THEN** a `standard.dead_entity_acts` finding is produced naming that entity

#### Scenario: Capability not usable yet

- **WHEN** a submission uses a capability whose status is `developing` and the model's `usableStatuses` are `available` and `mastered`
- **THEN** a `standard.capability_gating` finding is produced

#### Scenario: Model without usable statuses

- **WHEN** the active progression model defines no `usableStatuses`
- **THEN** the capability checker produces no finding

### Requirement: Code findings are advisory

Under `passes.validator_rules = 'code_assist'`, code findings SHALL be given to the narrator as a "must not narrate" list of at most 8 lines, and to the existing `validator` call as advisory context. A code finding alone MUST NOT block a chapter. Validator output MUST still pass through `evaluateRules`, so canon-exception suppression and reserved-rule handling are unchanged. When the key is absent or `model`, no code check runs.

#### Scenario: Finding steers the narrator

- **WHEN** code_assist is on and a dead-entity finding exists
- **THEN** the narrator prompt contains a must-not line for that entity, and the validator receives the finding as context

#### Scenario: Suppressed by a canon exception

- **WHEN** the validator reports a violation of a rule that a canon exception suppresses
- **THEN** the violation is suppressed exactly as it is without code checks

#### Scenario: Switch off

- **WHEN** `passes.validator_rules` is absent
- **THEN** turn context and validator input are identical to today

### Requirement: Checker failures never fail a turn

A checker that throws MUST be caught and logged, and SHALL be treated as producing no findings. The validator call's role, schema, retry and block-retry limit SHALL stay unchanged.

#### Scenario: Checker throws

- **WHEN** a code checker throws on malformed entity data
- **THEN** the turn proceeds with no code findings and the validator runs as usual
