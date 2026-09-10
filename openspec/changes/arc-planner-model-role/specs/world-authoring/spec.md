## MODIFIED Requirements

### Requirement: AI drafts or revises an arc plan as a GM-approved proposal

The World tab SHALL let a user holding role `owner` or `gm` generate a candidate arc plan with the model, in two forms: a **draft** from an optional free-text seed (plus the story's canon, active entities, recent chapters, and any existing plan), and a **revision** from a free-text instruction applied to the existing plan. Each generation SHALL declare the `arc_planner` model role, resolve its model from `stories.model_config` (falling back to that role's documented hosted default), validate the model output against the arc-plan schema (one retry with the parse error appended, then a typed error), and write a `usage_log` row per call. The generated plan SHALL be returned as a preview and MUST NOT be written to `turn_config.arc_plan` until the acting owner or GM explicitly confirms it. Confirming a previewed plan SHALL persist it through the same path and validation as a manual save. A member who is not owner or GM MUST NOT be able to invoke drafting, revision, or confirmation.

#### Scenario: GM drafts a plan from a seed

- **WHEN** an owner or GM submits "Draft with AI" with a seed like "three arcs building to a village-wide tournament"
- **THEN** the system returns a candidate arc plan matching the arc-plan schema, shown as a preview, and `turn_config.arc_plan` is unchanged until the GM confirms

#### Scenario: GM confirms a previewed plan

- **WHEN** an owner or GM confirms a previewed AI-drafted plan
- **THEN** the plan is validated and written to `turn_config.arc_plan` exactly as a manual save would, and appears on the World tab

#### Scenario: GM revises the existing plan with an instruction

- **WHEN** an owner or GM submits "Edit with AI" with "add a downtime arc after the war and push the finale back two chapters"
- **THEN** the system returns a revised candidate plan as a preview, leaving the stored plan unchanged until confirmed

#### Scenario: Arc drafting uses the arc_planner role

- **WHEN** a draft or revision generation runs
- **THEN** it declares the `arc_planner` role, not `researcher`, so its model can be configured independently of the World Advisor's

#### Scenario: Model output that does not match the schema fails cleanly

- **WHEN** the model's arc-plan output cannot be validated against the schema after one retry
- **THEN** the GM is shown a typed generation error, a `usage_log` row exists for each attempt, and `turn_config.arc_plan` is unchanged

#### Scenario: Player cannot invoke AI drafting

- **WHEN** a member holding role `player` or `spectator` invokes draft, revise, or confirm
- **THEN** the system rejects it and the stored plan is unchanged

#### Scenario: Drafting never auto-persists

- **WHEN** an AI draft or revision is generated but the GM navigates away without confirming
- **THEN** no change is made to `turn_config.arc_plan`
