## MODIFIED Requirements

### Requirement: Role-based model routing
Every model call SHALL declare its role from the defined role table and resolve its model string from the story's `model_config`. The system MUST NOT hardcode a model string at a call site. The defined role table SHALL include an `arc_planner` role for GM-authored arc-plan drafting and revision (per the `world-authoring` capability); it is a configurable text role — a story owner or GM MAY override its model from Model Settings — and its documented default SHALL be a hosted structured-output model so that arc drafting does not require a local model to be available.

#### Scenario: Narration call routes by role
- **WHEN** the engine generates a chapter
- **THEN** it requests the `narrator` role and the gateway resolves that role's model string from the story's `model_config`

#### Scenario: Role missing from configuration
- **WHEN** a story's `model_config` lacks an entry for a requested role
- **THEN** the gateway falls back to that role's documented default and records the fallback, rather than failing the call

#### Scenario: Roles are independently configurable
- **WHEN** the `narrator` and `extractor` roles are set to different models
- **THEN** each call uses the model for its own role

#### Scenario: Arc planning routes by its own role
- **WHEN** a GM invokes "Draft with AI" or "Edit with AI" on the arc plan
- **THEN** the call declares the `arc_planner` role and the gateway resolves that role's model — independently of the `researcher` role's model

#### Scenario: Arc planner default is hosted
- **WHEN** a story's `model_config` has no `arc_planner` entry
- **THEN** the gateway falls back to the documented hosted default for `arc_planner`, and records the fallback, rather than using a local model
