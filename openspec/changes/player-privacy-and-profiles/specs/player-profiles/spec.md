## ADDED Requirements

### Requirement: Private profile settings
Each user SHALL be able to store a default voice description, an optional default voice id and an appearance description in `player_profile_settings`. RLS, created in the same migration, MUST allow only the user to read and write their row, and no delete policy SHALL exist. The account data export SHALL include the row.

#### Scenario: Self write
- **WHEN** a user saves an appearance description under 2,000 characters
- **THEN** their row is updated

#### Scenario: Co-member cannot read
- **WHEN** a co-member queries another user's profile settings
- **THEN** no row is returned

### Requirement: Profile text is copied, not linked
Filling a character from the profile SHALL copy the text into a chosen field through the normal edit path and append an `entity_history` row. Later profile edits MUST NOT change any character.

#### Scenario: Fill from profile
- **WHEN** a controller uses "Fill from my profile" on their character
- **THEN** the field holds the copied text and an `entity_history` row is written

### Requirement: Player-chosen character voice and precedence
The controller of a character SHALL be able to set or clear its voice through RPCs that write `character_voice_choices` (member-readable, no client writes) and append `entity_history`. Voice precedence MUST be: the player's choice, then a GM manual assignment in the sidecar, then `voice_caster` auto-casting. The profile default voice MUST NOT apply unless the player copies it into the character choice.

#### Scenario: Locked character skipped by auto-cast
- **WHEN** cast-voices runs for a story where a character has a player choice
- **THEN** that character is omitted from the `voice_caster` input and any returned mapping for it is dropped by the Zod post-parse

#### Scenario: Non-controller refused
- **WHEN** a player who does not control the character calls `set_character_voice`
- **THEN** the call is refused

#### Scenario: Invalid cast output
- **WHEN** `voice_caster` output is invalid after one retry with the error appended
- **THEN** a typed error is returned, no voice is assigned, and a `usage_log` row exists for each attempt

### Requirement: Profile pictures
A user SHALL be able to upload one avatar to the private `profile-avatars` bucket at `<user_id>/avatar`, limited to 1 MB and to PNG, JPEG or WebP. The server MUST check magic bytes and size before recording `profiles.avatar_path`. Avatars SHALL be readable by the user, by users who share a story with them, and by site moderators, through signed URLs. No delete policy SHALL exist on the bucket.

#### Scenario: SVG refused
- **WHEN** a user uploads an SVG file
- **THEN** the upload is refused and the previous avatar is kept

#### Scenario: Non-co-member cannot read
- **WHEN** a user who shares no story with the avatar owner requests the object
- **THEN** access is denied

#### Scenario: Moderator clears avatar
- **WHEN** a moderator calls `moderator_clear_avatar` with a reason
- **THEN** `avatar_path` is cleared, a moderation event is appended, and the stored object is kept

### Requirement: Avatars on the map are deferred
Showing player avatars on a story map SHALL NOT be implemented until the `procedural-world-map` change's stages C and D are approved and built.

#### Scenario: No map markers yet
- **WHEN** this change is implemented through slice 9
- **THEN** no map code reads `profiles.avatar_path`
