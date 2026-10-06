## MODIFIED Requirements

### Requirement: Role-based model routing
Every model call SHALL declare its role from the defined role table and resolve its model string from the story's `model_config`. The system MUST NOT hardcode a model string at a call site. The defined role table SHALL include `beat_checker`, a configurable text role with a documented hosted default, used only by the post-publish beat check.

#### Scenario: Narration call routes by role
- **WHEN** the engine generates a chapter
- **THEN** it requests the `narrator` role and the gateway resolves that role's model string from the story's `model_config`

#### Scenario: Role missing from configuration
- **WHEN** a story's `model_config` lacks an entry for a requested role
- **THEN** the gateway falls back to that role's documented default and records the fallback, rather than failing the call

#### Scenario: Roles are independently configurable
- **WHEN** the `narrator` and `extractor` roles are set to different models
- **THEN** each call uses the model for its own role

#### Scenario: Beat check routes by its own role
- **WHEN** the post-publish beat check calls the model
- **THEN** it requests the `beat_checker` role and the gateway resolves that role's model from the story's `model_config`, falling back to the documented hosted default when the story has no entry for it

#### Scenario: Premise generation routes by role under a chosen preset
- **WHEN** a premise is generated for a draft whose stored model preset selects the local profile
- **THEN** the call still requests the `premise` role and resolves its model string from the selected preset's config, with no model string named at the call site
