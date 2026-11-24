## ADDED Requirements

### Requirement: Player private notes to the GM side
A story member with role `owner`, `gm` or `player` SHALL be able to write a private note in that story. Each note MUST be stored in `player_gm_notes`, whose RLS is created in the same migration as the table. A note SHALL carry `share_with_gm` and `share_with_narrator` flags, at least one of which MUST be true. A `spectator` MUST NOT be able to create a note.

#### Scenario: Player writes a note
- **WHEN** a player submits a note with body text and both share flags true
- **THEN** a `player_gm_notes` row is created with `status = 'open'` and `author_id` equal to the player

#### Scenario: Spectator refused
- **WHEN** a spectator attempts to insert a note
- **THEN** the insert is refused by RLS

#### Scenario: Both flags false refused
- **WHEN** a note is submitted with `share_with_gm = false` and `share_with_narrator = false`
- **THEN** the insert fails the table check and no row is written

### Requirement: Private note readers
A note SHALL be readable by its author while the author is a member, and by a story owner or GM only when `share_with_gm` is true and that owner or GM does not have no-peek enabled. Other players, spectators, non-members and share-link viewers MUST NOT be able to read any note. A note with `share_with_gm = false` MUST NOT be readable by any human other than its author.

#### Scenario: Another player cannot read
- **WHEN** a player queries `player_gm_notes` in a story where a different player wrote a note
- **THEN** no rows are returned for the other player's note

#### Scenario: GM reads a shared note
- **WHEN** a GM without no-peek queries notes in the story
- **THEN** notes with `share_with_gm = true` are returned

#### Scenario: Narrator-only note hidden from GM
- **WHEN** a GM queries a note whose `share_with_gm` is false
- **THEN** the note is not returned

### Requirement: Note lifecycle without deletion
The author SHALL be able to edit the body, the share flags and the linked character, and to withdraw a note, only while it is `open`. A story owner or GM who can read a note SHALL be able to mark it `acknowledged` or `archived` through an RPC. No client role MUST be able to delete a note.

#### Scenario: Author withdraws
- **WHEN** the author sets an open note's status to `withdrawn`
- **THEN** the row remains and is excluded from narrator context

#### Scenario: GM cannot edit body
- **WHEN** a GM attempts to update a note's body
- **THEN** the update is refused

#### Scenario: Delete refused
- **WHEN** any authenticated user attempts to delete a note
- **THEN** no row is deleted

### Requirement: Engine use of private notes
The narrator SHALL receive notes with `share_with_narrator = true`, status `open` or `acknowledged`, and an author who is still a member, read through a service-only RPC. Each note body MUST be wrapped in the untrusted-content fence. The summarizer, extractor, illustrator, embedder, gatekeeper, moderator, full-text search, share links, realtime and the Voice Lab snapshot MUST NOT receive note content.

#### Scenario: Note reaches narrator fenced
- **WHEN** a turn is generated in a story with an eligible note
- **THEN** the narrator prompt contains the note body inside a nonce fence in the private-notes block

#### Scenario: Extractor does not receive notes
- **WHEN** extraction runs for a chapter in a story with eligible notes
- **THEN** the extractor input contains no note body

### Requirement: Exports of private notes
A user's account data export SHALL include the notes that user authored. Story exports MUST NOT include private notes for any requester.

#### Scenario: Account export
- **WHEN** a player requests their account data export
- **THEN** the export contains their own notes and no other user's notes

#### Scenario: Story export excludes notes
- **WHEN** an owner exports a story
- **THEN** the export contains no private note content
