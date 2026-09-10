## MODIFIED Requirements

### Requirement: Proposal evaluation against universe rules and entity state
When a turn's submissions include a proposal to evaluate, the system SHALL evaluate each one with a model call declaring role `gatekeeper`, resolved from `stories.model_config`, given the universe's rules, its active progression model(s), and the proposing entity's current state. The evaluation MUST run after context assembly and before the Narrator call for that turn, so the Narrator receives the ruling as an input. This MUST be the same evaluation path regardless of which progression model, genre, or universe is active.

A submission produces a proposal to evaluate when it carries an entity (a character action) — its action `content` is the proposal — OR when it carries an explicit `proposal` payload. A submission with no entity and no explicit `proposal` produces nothing to evaluate. A character-action submission marked `take_as_fact` (see "Per-action take-as-fact bypass") is NOT evaluated.

#### Scenario: Character action triggers evaluation
- **WHEN** a turn includes a submission that carries an entity and is not marked `take_as_fact`
- **THEN** the Gatekeeper evaluates that character's action against its entity state before the Narrator generates the chapter

#### Scenario: Explicit proposal triggers evaluation
- **WHEN** a turn's submissions include a non-empty explicit `proposal` payload
- **THEN** the Gatekeeper evaluates it before the Narrator generates the chapter

#### Scenario: Story action skips evaluation
- **WHEN** a turn's only submission carries no entity and no explicit `proposal` payload
- **THEN** the Gatekeeper does not run for that submission and no `proposals` row is written for it

#### Scenario: Evaluation is progression-model-agnostic
- **WHEN** a proposal is evaluated in a story using `ability_unlock` and, separately, one using `none`
- **THEN** the same Gatekeeper code path runs for both, differing only in which universe rules and entity fields are supplied as input, with no branch naming either model

## ADDED Requirements

### Requirement: Per-action take-as-fact bypass
A submission MAY carry a `take_as_fact` flag. When set, the Gatekeeper MUST NOT be called for that submission, no `proposals` row is written for it, and the Narrator's ruling input for that turn MUST include a line stating that action is an established fact rather than an attempt. The flag MUST only be honored when set by a user holding role `owner` or `gm` for the story; a `take_as_fact` value from any other user MUST be ignored (treated as false) and the submission evaluated normally. Every honored `take_as_fact` submission MUST write an append-only audit record (per the `canon-exceptions` capability) naming the story, the entity, the action text, and the acting user.

#### Scenario: Owner marks an action as fact
- **WHEN** an `owner` submits a character action with `take_as_fact` set
- **THEN** the Gatekeeper is not called for it, no `proposals` row is written for it, an audit record is written, and the Narrator prompt states that action is a given

#### Scenario: Non-manager cannot bypass
- **WHEN** a user holding role `player` submits a character action with `take_as_fact` set
- **THEN** the flag is ignored, the action is evaluated by the Gatekeeper normally, and no audit record is written

#### Scenario: Bypass is per-submission
- **WHEN** a turn has one `take_as_fact` character action and one ordinary character action
- **THEN** only the ordinary one is evaluated by the Gatekeeper, and the Narrator prompt carries a fact line for the first and a verdict line for the second

## MODIFIED Requirements

### Requirement: Proposals table
Every evaluated proposal SHALL be persisted as a row in a `proposals` table (`story_id`, `entity_id`, `proposal`, `verdict`, `reasoning`, `imposed_limits`, `suggested_alternative`, `narrative_cost`, `gm_override`, `created_at`), gated by RLS through `story_members` matching the story's existing access pattern. `gm_override` MUST default to false and MUST only ever be set true by the `canon-exceptions` capability's override action — never by the Gatekeeper call itself. A submission marked `take_as_fact` does not produce a `proposals` row; it produces a `canon-exceptions` audit record instead.

#### Scenario: Row written on evaluation
- **WHEN** the Gatekeeper produces a parsed verdict for a proposal
- **THEN** a `proposals` row is written with that verdict before the Narrator call begins

#### Scenario: No proposals row for a take-as-fact action
- **WHEN** a character action is submitted with `take_as_fact` honored
- **THEN** no `proposals` row is written for it and a `canon-exceptions` audit record is written instead

#### Scenario: Access gated through membership
- **WHEN** a user who is not a member of the proposal's story attempts to read the `proposals` row
- **THEN** the read is denied by RLS
