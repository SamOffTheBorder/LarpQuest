## ADDED Requirements

### Requirement: Collapsed chapter Quick Status
Every generated chapter displayed in a story reading flow SHALL render a Quick Status control before its prose. The control MUST start collapsed whenever that chapter card is rendered or refreshed, and revealing it MUST be an explicit viewer action. Its contents MUST be derived from structured entity state, not narrator prose.

#### Scenario: New chapter is initially compact
- **WHEN** a generated chapter first appears after successful generation or a story-page refresh
- **THEN** its Quick Status rows are hidden behind the collapsed control above the chapter prose

#### Scenario: Viewer reveals state
- **WHEN** a viewer activates a chapter's Quick Status control
- **THEN** that chapter alone reveals its structured status rows without changing prose, entity state, or another chapter's disclosure state

### Requirement: Player and chapter-relevant entity coverage
Quick Status SHALL list every active entity controlled by a story member, followed by active entities whose structured state changed in the chapter, with duplicates removed. The status renderer MUST use schema metadata and structured values generically and MUST NOT special-case a universe, genre, media type, character name, or field name.

#### Scenario: Five player characters and an involved NPC
- **WHEN** a story has five active player-controlled entities and an active unclaimed entity with a state diff linked to a chapter
- **THEN** Quick Status lists all five player-controlled entities and the additional involved entity once each

#### Scenario: Extraction has not finished
- **WHEN** a published chapter's extraction is still pending and therefore has no chapter-linked state diffs
- **THEN** Quick Status still lists every active player-controlled entity and does not invent an additional relevant entity

#### Scenario: Unpinned story
- **WHEN** a story has no pinned universe schema
- **THEN** Quick Status renders the entity lifecycle status and opaque structured data without dropping the entity or naming a universe-specific field

