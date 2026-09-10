## MODIFIED Requirements

### Requirement: Submissions persist independently of generation
Submissions SHALL be written to durable storage when submitted, before any generation is attempted. No generation outcome — success, failure, timeout, or retry exhaustion — may delete or alter a submission. Creating or editing a submission for a claimed entity additionally requires the acting user to control that entity, per the `entity-claiming` capability.

A submission MAY carry a `take_as_fact` flag. The system MUST persist it as `false` unless the acting user holds role `owner` or `gm` for the story, regardless of what the request supplied. For an entity-attached submission, the submission's action `content` is what the Gatekeeper rules on (per the `gatekeeper` capability), so a character action no longer needs a separate proposal field to be evaluated.

#### Scenario: Generation fails after submission
- **WHEN** generation for a turn fails at any point
- **THEN** every submission for that turn remains intact and the turn becomes retryable without the user re-entering anything

#### Scenario: Turn is retried
- **WHEN** a `failed` turn is retried
- **THEN** the original submissions are reused verbatim, and a new generation attempt begins

#### Scenario: Non-manager take-as-fact flag is dropped
- **WHEN** a user holding role `player` submits with `take_as_fact` set true
- **THEN** the submission is stored with `take_as_fact` false and is evaluated by the Gatekeeper normally

#### Scenario: Owner take-as-fact flag is kept
- **WHEN** a user holding role `owner` or `gm` submits a character action with `take_as_fact` set true
- **THEN** the submission is stored with `take_as_fact` true and the Gatekeeper is skipped for it per the `gatekeeper` capability
