## MODIFIED Requirements

### Requirement: Story creation
An authenticated user SHALL be able to create a story by supplying a title and a content rating, and MAY optionally pin it to a published universe version. The system MUST record the creator as the owner in `story_members` in the same transaction that inserts the story. The creation path SHALL accept a base model preset and an optional set of per-role model overrides, and SHALL seed `model_config` with the overrides merged over the base preset rather than a hardcoded default; this applies whether the story is created blank or from an approved premise, in which case the base preset and overrides are those the GM configured during intent capture. The universe pin, whether set from the direct path or the premise path, SHALL be chosen from a data-driven list of universes the user can pin; the system MUST NOT present a fixed list of genres or media types as the source of that choice, and no engine behavior MAY branch on which universe was chosen.

#### Scenario: Story is created successfully
- **WHEN** an authenticated user submits a valid title and content rating
- **THEN** the system inserts a `stories` row with `current_turn` 0 and status `active`, inserts a `story_members` row with role `owner`, and redirects to the story

#### Scenario: Story created with a universe
- **WHEN** an authenticated user submits a valid title, content rating, and an existing published universe
- **THEN** the system inserts the `stories` row with `universe_id` and `universe_version` set to that universe's latest published version at creation time

#### Scenario: Membership insert fails
- **WHEN** the `story_members` insert fails after the `stories` insert
- **THEN** the whole operation rolls back, leaving no orphaned story that its creator cannot access

#### Scenario: Invalid title
- **WHEN** a user submits an empty title or one over the length limit
- **THEN** the system rejects the request with a validation error and creates nothing

#### Scenario: Premise-created story honors the configured models
- **WHEN** a premise draft whose stored intent sets a base preset and one or more per-role model overrides is approved
- **THEN** the created story's `model_config` is the overrides merged over that base preset, not the hardcoded default profile

#### Scenario: Per-role overrides win over the base preset at creation
- **WHEN** a story is created with the local base preset and a per-role override for `narrator`
- **THEN** `model_config.narrator` is the override and every other role keeps the local preset's model

#### Scenario: Universe chosen from a data list, not a genre menu
- **WHEN** a user picks a universe while creating a story from either the direct or the premise path
- **THEN** the choice is made from a list of universe records the user can pin, the stored value is a universe id or null, and no genre or media-type token is stored or passed downstream
