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

Under `passes.validator_rules = 'code_assist'`, code findings SHALL be given to the narrator as a "must not narrate" list and to the validator call that owns the finding's rule as advisory context. A code finding alone MUST NOT block a chapter. Validator output MUST still pass through `evaluateRules`, so canon-exception suppression and reserved-rule handling are unchanged. When the key is absent or `model`, no code check runs. A capability status that the progression model does not declare in its own `statuses` SHALL produce no finding, so unknown data cannot create a finding.

#### Scenario: Finding steers the narrator

- **WHEN** code_assist is on and a dead-entity finding exists for a member-visible rule
- **THEN** the narrator prompt contains a must-not line for that entity, and the member validator call receives the finding as context

#### Scenario: Undeclared status ignored

- **WHEN** a capability's status is a value the progression model does not list in its `statuses`
- **THEN** the capability checker produces no finding for it

### Requirement: Findings go only to the validator call that owns the rule

Each code finding SHALL be routed by the visibility of the rule that produced it, using the same split as `runValidation` in `apps/web/src/lib/engine/validator.ts`. A finding for a member-visible rule (visibility not `gm`) MUST go only to the member validator call. A finding for a private rule (visibility `gm`) MUST go only to the private validator call, and MUST NOT appear in the member call's input, in any explanation stored under a public rule, or in the narrator's must-not list. The narrator's must-not list SHALL be built from member-visible findings only.

#### Scenario: Private rule finding stays private

- **WHEN** a code checker produces a finding for a rule with visibility `gm`
- **THEN** the finding appears in the private validator call's input only, and neither the member call input nor the narrator prompt contains it

#### Scenario: Member finding not duplicated into the private call

- **WHEN** a code checker produces a finding for a member-visible rule and a private batch also runs
- **THEN** the finding appears in the member call's input and not in the private call's input

### Requirement: The must-not list has a fixed size and overflow rule

Findings SHALL be ordered deterministically: by the order of their rules in the `applicableRules` result, then by entity id ascending. When there are 8 or fewer findings for a validator call or for the narrator list, all SHALL be rendered one per line. When there are more than 8, the narrator list MUST render the first 7 findings followed by one line `and N more`, where N is the number not rendered. The owning validator call MUST still receive every finding, not only the rendered lines.

#### Scenario: Eleven findings

- **WHEN** code_assist produces 11 member-visible findings
- **THEN** the narrator list has 8 lines, the first 7 findings in order and then `and 4 more`, and the member validator call receives all 11 findings

#### Scenario: Exactly eight findings

- **WHEN** code_assist produces 8 member-visible findings
- **THEN** the narrator list has 8 finding lines and no overflow line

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
