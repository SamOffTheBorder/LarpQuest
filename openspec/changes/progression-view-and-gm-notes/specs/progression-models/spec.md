## MODIFIED Requirements

### Requirement: Progression model dispatch table
The engine SHALL resolve a universe version's progression semantics through a dispatch table keyed by a `progression_model` slug, mirroring the turn-mode dispatch pattern. Callers MUST resolve the model once and use what is returned; no caller MUST branch on the model's name. A resolved `ProgressionModel` MAY additionally expose an optional `describe(progressionConfig?)` method that returns the model's status list, its allowed transitions per status, its terminal statuses, and its configured cause tags for read-only display — or a null/empty description for a model with no status ladder. `describe` MUST be additive: a caller that only validates transitions is unaffected by its presence or absence.

#### Scenario: Registered model resolves
- **WHEN** the engine resolves a universe version whose `progression_model` is a registered slug
- **THEN** it receives the corresponding `ProgressionModel` implementation and calls its hooks without inspecting which slug it came from

#### Scenario: Unknown model rejected
- **WHEN** a universe version names a `progression_model` that is not registered
- **THEN** the system rejects the write (or, at resolution time, throws a typed error) rather than silently falling back to a default

#### Scenario: Adding a model is additive
- **WHEN** a new progression model is added to the dispatch table
- **THEN** no existing caller of `resolveProgressionModel` requires modification

#### Scenario: Model describes itself for display
- **WHEN** a display surface calls `describe(progressionConfig)` on a resolved model with a status ladder
- **THEN** it receives the statuses, the per-status allowed transitions, the terminal statuses, and the configured cause tags, and renders them without branching on the model's name

#### Scenario: `none` model has no ladder to describe
- **WHEN** `describe()` is called on the `none` model
- **THEN** it returns a null or explicitly empty description, and validation callers are unaffected
