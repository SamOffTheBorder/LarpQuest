## ADDED Requirements

### Requirement: Private player material in narrator context
Context assembly SHALL accept optional private notes and private sheet values as inputs and render them only into the narrator's context, in labelled GM-only blocks. Each player-authored text MUST be wrapped in the untrusted-content fence. Private notes MUST be capped at 2,000 characters per author and 8,000 characters per turn, newest first. Context built for any other role MUST NOT include these blocks.

#### Scenario: Notes capped
- **WHEN** eligible notes exceed 8,000 characters in total
- **THEN** only the newest notes within the per-author and per-turn caps are included

#### Scenario: No private input
- **WHEN** context is assembled without private notes or private values
- **THEN** no private block appears and the rest of the context is unchanged

#### Scenario: Summarizer context
- **WHEN** context is assembled for the summarizer
- **THEN** it contains no private note or private sheet value
