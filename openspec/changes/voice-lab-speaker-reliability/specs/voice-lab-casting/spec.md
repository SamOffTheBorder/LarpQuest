## ADDED Requirements

### Requirement: Non-spoken blocks are skipped
The Voice Lab SHALL NOT synthesize the "Player choices" block of a chapter.

#### Scenario: Player choices block present
- **WHEN** a chapter contains a "Player choices, this round" block
- **THEN** the parser marks its segments non-spoken and the player skips them

### Requirement: Distinct default voices
A new character SHALL receive a default voice that is not the Narrator voice, chosen deterministically from its sheet.

#### Scenario: Two new characters
- **WHEN** two characters are added with different sheets
- **THEN** each has a non-Narrator voice and the choice is repeatable

### Requirement: Narrator-voice flag
The Voice Lab MUST flag any character that has dialogue but uses the Narrator voice.

#### Scenario: Speaking character on Narrator voice
- **WHEN** a character with dialogue lines has the Narrator preset
- **THEN** the roster shows a warning badge for that character

### Requirement: Entity-keyed roster sync
Roster sync SHALL match characters by StoryForge entity id, not by name.

#### Scenario: Same name in two stories
- **WHEN** two entities share a name in different stories
- **THEN** each keeps its own Voice Lab character and no merge occurs by name
