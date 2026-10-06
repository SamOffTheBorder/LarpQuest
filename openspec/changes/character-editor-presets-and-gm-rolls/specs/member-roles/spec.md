## ADDED Requirements

### Requirement: Rolling a field is an owner/GM-only affordance
The control that randomly fills a rollable schema field (see entity-schema spec, "A field with a bounded set of possible values may be randomly filled") SHALL be shown only to a story member with role `owner` or `gm`. A `player` or `spectator` MUST NOT see the roll control, on any entity, including one they control.

#### Scenario: GM sees the roll control
- **WHEN** a user with role `gm` opens the edit form for a rollable field
- **THEN** the roll control is rendered for that field

#### Scenario: Player does not see the roll control, even on their own character
- **WHEN** a user with role `player` opens the edit form for a rollable field on an entity they control
- **THEN** the roll control is not rendered for that field

#### Scenario: Owner-run, GM-less story
- **WHEN** a story has no member with role `gm` and the owner opens the edit form for a rollable field
- **THEN** the roll control is rendered, since `owner` always satisfies the owner-or-gm check
