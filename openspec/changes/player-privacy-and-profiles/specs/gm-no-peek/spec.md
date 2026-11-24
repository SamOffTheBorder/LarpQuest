## ADDED Requirements

### Requirement: Per-GM no-peek preference
A story owner or GM SHALL be able to turn no-peek on or off for themselves in a story through the `set_gm_no_peek` RPC. The preference MUST be stored in `story_gm_privacy` with RLS created in the same migration. Clients MUST NOT write the table directly, and no user MUST be able to set another user's preference.

#### Scenario: GM enables no-peek
- **WHEN** a GM calls `set_gm_no_peek` with `enabled = true`
- **THEN** their own row has `no_peek = true` and an event row is appended

#### Scenario: Player cannot set it
- **WHEN** a player calls `set_gm_no_peek`
- **THEN** the call is refused

### Requirement: No-peek enforced at RLS
While no-peek is on, the private-read helpers SHALL exclude that owner or GM, so RLS denies them private notes, private sheet values and private sheet history for characters they do not control. A GM who controls a character MUST still read that character's private values. Engine service-only reads MUST NOT be affected by the preference.

#### Scenario: No-peek GM denied notes
- **WHEN** a GM with no-peek on queries `player_gm_notes`
- **THEN** no note rows are returned

#### Scenario: GM still sees own character
- **WHEN** a GM with no-peek on reads private fields of a character they control
- **THEN** the values are returned

#### Scenario: Narrator unaffected
- **WHEN** a turn is generated while the GM has no-peek on
- **THEN** the narrator still receives eligible notes and private values

### Requirement: Visible and honest no-peek
Every story member SHALL be able to read each GM's current no-peek state and the append-only history of changes in `story_gm_privacy_events`. The toggle UI MUST state that no-peek does not hide published prose, other players' pending submissions, leak-flag counts, anything read after switching it off, or anything readable by the database operator or service-role key holder. Hidden material MUST be shown as a placeholder, not silently omitted.

#### Scenario: Player sees GM state
- **WHEN** a player opens the members page
- **THEN** each GM with no-peek on shows a badge and the change history is listed

#### Scenario: Placeholder shown
- **WHEN** a GM with no-peek on views another player's character page
- **THEN** the private section shows "Hidden by no-peek" instead of values
