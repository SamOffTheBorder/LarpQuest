## MODIFIED Requirements

### Requirement: Per-story Progression tab

The system SHALL provide a per-story route `/stories/[storyId]/rules`, reachable from the story navigation as "Rules", viewable by every member of the story (any role). It MUST render, read-only, three sections: the story's hard rule set, its progression model, and its ratified canon exceptions. It MUST NOT offer any control that edits a rule, the progression model, the universe version, entity state, or a canon exception. A user who is not a member of the story MUST be denied access, the same as any other per-story route.

The **progression section** MUST render the story's active progression model's name and, if the model has a status ladder, each status with the statuses it may transition to and which statuses are terminal, plus any configured cause tags. When the model has no ladder (`none`), this section states progression is unconstrained. The model MUST resolve through the progression dispatch table and the section MUST render whatever the model's self-description returns without branching on the model's name.

#### Scenario: Member opens the Rules tab

- **WHEN** any member of a story opens `/stories/[storyId]/rules`
- **THEN** the page renders the hard-rules section, the progression section, and the canon-exceptions section, all read-only

#### Scenario: Non-member is denied

- **WHEN** a user who is not a member of the story requests the Rules tab
- **THEN** access is denied, the same as any other per-story route

#### Scenario: Progression section, model with a ladder

- **WHEN** the story's progression model enforces a status lifecycle
- **THEN** the progression section shows each status, the statuses it may transition to, and which are terminal, plus the configured cause tags when the model uses them

#### Scenario: Progression section, unconstrained model

- **WHEN** the story has no pinned universe version (progression model `none`)
- **THEN** the progression section states that progression is unconstrained

#### Scenario: No editing controls

- **WHEN** a member (including an owner or GM) views the Rules tab
- **THEN** no control on the page edits a rule, the progression model, the universe version, entity state, or a canon exception

### Requirement: Progression model self-description

`resolveProgressionModel(slug)` SHALL return a model that can describe itself for display: given the owning universe version's `progression_config`, it returns its status list, its allowed transitions per status, its terminal statuses, and its configured cause tags — or a null description for a model with no ladder. The Rules tab MUST render whatever the description contains without branching on the model's name.

#### Scenario: Ladder model describes itself

- **WHEN** the Rules tab requests the description of a model that enforces a status lifecycle
- **THEN** it receives the statuses, the per-status allowed transitions, and the terminal statuses, and renders them without inspecting which model produced them

#### Scenario: `none` model describes itself as unconstrained

- **WHEN** the Rules tab requests the description of the `none` model
- **THEN** it receives a null (or explicitly empty) description and renders the unconstrained-progression message

#### Scenario: Description is additive to the dispatch contract

- **WHEN** a new progression model is added with a self-description
- **THEN** no existing caller of `resolveProgressionModel` that only uses transition validation requires modification

## ADDED Requirements

### Requirement: Rules tab hard-rules section

The Rules tab's hard-rules section SHALL render the story's effective validation rule set — the engine's Standard Rule Pack plus the pinned universe version's research-derived `validation_rules`, filtered to those whose `applies_when` matches the story's active progression model, exactly the set the turn loop assembles for evaluation. Each rule MUST be shown with its id, its source (`engine`, `research`, or `user`), its severity, and its natural-language check. A rule that a story-wide `canon_exceptions` row disables (a row whose `rule_id` matches and whose `entity_id` and `capability_id` are both null) MUST be shown marked as disabled, not omitted. The pinned universe version's `canon_bible_rules_only` content SHALL also be rendered in this section as reference. When the story has no pinned universe version, the section states there is no universe canon rule set and shows only the Standard Rule Pack.

#### Scenario: Effective rule set shown

- **WHEN** a member opens the Rules tab for a story with a pinned universe
- **THEN** the hard-rules section lists every rule `applicableRules` returns for the story's progression model, each with id, source, severity, and check, plus the universe version's `canon_bible_rules_only` content

#### Scenario: A rule disabled by a story-wide exception

- **WHEN** a story-wide `canon_exceptions` row (null entity, null capability) names a rule id that appears in the effective set
- **THEN** that rule is still listed, marked as disabled

#### Scenario: Story with no pinned universe

- **WHEN** the story has no pinned universe version
- **THEN** the hard-rules section states there is no universe canon rule set and shows only the Standard Rule Pack

#### Scenario: Read from the same source as evaluation

- **WHEN** the hard-rules section renders
- **THEN** the rule set it shows is the output of `applicableRules(researchRules, progressionModel)` — the same function the validator loop uses — with no separate or diverging rule assembly

### Requirement: Rules tab canon-exceptions section

The Rules tab's canon-exceptions section SHALL list every `canon_exceptions` row for the story, read-only. Each entry MUST show the rule id, the scope (the entity and/or capability the exception is scoped to, or "story-wide" when both are null), the exception note, who created it, and when. The list MUST be readable by every story member, gated through `story_members` by the table's existing RLS. The section MUST NOT offer a control to create, edit, or delete an exception — that remains the Consistency tab's override action.

#### Scenario: Exceptions listed

- **WHEN** a member opens the Rules tab for a story that has canon exceptions
- **THEN** each `canon_exceptions` row is listed with its rule id, scope, note, creator, and timestamp

#### Scenario: Story-wide scope shown distinctly

- **WHEN** a canon exception has null `entity_id` and null `capability_id`
- **THEN** its scope is shown as "story-wide"

#### Scenario: Empty list

- **WHEN** the story has no canon exceptions
- **THEN** the section renders an empty state and offers no controls

#### Scenario: Creation stays on Consistency

- **WHEN** a GM or owner views the canon-exceptions section
- **THEN** there is no create, edit, or delete control; creating an exception is done from the Consistency tab's override action
