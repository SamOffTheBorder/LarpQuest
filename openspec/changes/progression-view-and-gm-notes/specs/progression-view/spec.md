## ADDED Requirements

### Requirement: Per-story Progression tab

The system SHALL provide a per-story route `/stories/[storyId]/progression`, reachable from the story navigation, viewable by every member of the story (any role). It MUST render the story's active progression model as read-only information — its name, its capability-status ladder, and any configured cause tags — and MUST NOT offer any control that edits the model, the universe version, or entity state.

#### Scenario: Member opens the Progression tab

- **WHEN** any member of a story opens `/stories/[storyId]/progression`
- **THEN** the page renders the story's active progression model's name and, if the model has a status ladder, each status with the statuses it may transition to and which statuses are terminal

#### Scenario: Non-member is denied

- **WHEN** a user who is not a member of the story requests the Progression tab
- **THEN** access is denied, the same as any other per-story route

#### Scenario: Story with no pinned universe

- **WHEN** the story has no pinned universe version (progression model `none`)
- **THEN** the page states that progression is unconstrained — capabilities and other fields change freely within their schema types, with no status-lifecycle enforcement

#### Scenario: Model with configured cause tags

- **WHEN** the story's progression model reads narrative-cause tags from `progression_config` and the config supplies a non-empty set
- **THEN** the page lists those cause tags as the values a capability transition may cite

#### Scenario: Model with a ladder but no cause tags

- **WHEN** the story's progression model has a status ladder but does not use cause tags
- **THEN** the page shows the ladder and omits any cause-tag section, without error

### Requirement: Progression model self-description

`resolveProgressionModel(slug)` SHALL return a model that can describe itself for display: given the owning universe version's `progression_config`, it returns its status list, its allowed transitions per status, its terminal statuses, and its configured cause tags — or a null description for a model with no ladder. The Progression tab MUST render whatever the description contains without branching on the model's name.

#### Scenario: Ladder model describes itself

- **WHEN** the Progression tab requests the description of a model that enforces a status lifecycle
- **THEN** it receives the statuses, the per-status allowed transitions, and the terminal statuses, and renders them without inspecting which model produced them

#### Scenario: `none` model describes itself as unconstrained

- **WHEN** the Progression tab requests the description of the `none` model
- **THEN** it receives a null (or explicitly empty) description and renders the unconstrained-progression message

#### Scenario: Description is additive to the dispatch contract

- **WHEN** a new progression model is added with a self-description
- **THEN** no existing caller of `resolveProgressionModel` that only uses transition validation requires modification
