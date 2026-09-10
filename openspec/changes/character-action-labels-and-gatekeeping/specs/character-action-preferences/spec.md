## ADDED Requirements

### Requirement: Per-account character-action label style

Each account SHALL have a `character_action_label` preference with exactly one of three values — `player-prefixed`, `plain`, or `name-only` — persisted on `user_preferences` and defaulting to `player-prefixed`. The turn panel MUST render the heading of a character-action section (a section whose submission carries an entity) from the viewing user's own preference:

- `player-prefixed` → `Player — Character action · <character name>`
- `plain` → `Character action · <character name>`
- `name-only` → `<character name>`

The preference MUST NOT affect the `GM — Story action` section (a submission with no entity), any submission's content, or any generation, gatekeeping, or persistence behavior. Each viewer sees headings rendered from their own preference regardless of who controls the character.

#### Scenario: Default label style

- **WHEN** an account that has never set the preference views a turn with a controlled character
- **THEN** the character-action section is headed `Player — Character action · <character name>`

#### Scenario: Plain style selected

- **WHEN** an account with `character_action_label = 'plain'` views a turn with a controlled character named "Sammy Uchiha"
- **THEN** the section is headed `Character action · Sammy Uchiha`

#### Scenario: Name-only style selected

- **WHEN** an account with `character_action_label = 'name-only'` views a turn with a controlled character named "Sammy Uchiha"
- **THEN** the section is headed `Sammy Uchiha`

#### Scenario: Story-action section is unaffected

- **WHEN** an owner/GM with any `character_action_label` value views a turn
- **THEN** the no-entity narration section is still headed `GM — Story action`

#### Scenario: Preference is per-viewer

- **WHEN** two accounts with different `character_action_label` values view the same turn and the same controlled character
- **THEN** each sees the heading rendered from their own preference, and the underlying submission is identical for both

### Requirement: Setting the label style

The account preferences UI SHALL let a signed-in user choose among the three `character_action_label` values and persist the choice to their `user_preferences` row. An invalid value MUST be rejected and the stored value left unchanged.

#### Scenario: User changes the style

- **WHEN** a signed-in user selects a different label style in settings
- **THEN** their `user_preferences.character_action_label` is updated and subsequent turn-panel renders for that user use the new style

#### Scenario: Invalid value rejected

- **WHEN** a write supplies a `character_action_label` value outside the three allowed
- **THEN** the system rejects it and the stored preference is unchanged
