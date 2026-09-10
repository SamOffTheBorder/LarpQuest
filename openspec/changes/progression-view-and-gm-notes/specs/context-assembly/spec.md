## MODIFIED Requirements

### Requirement: Context assembly contents
The assembled context SHALL include the compressed canon bible (per the universe version's `context_policy.canon_compression`), the story's tone and style directives, every entity with status `active`, the world ledger, the last N chapters in full prose, the top-K retrieved chapter or arc summaries by vector similarity to the current turn's input, the current turn's scene setup, and all submissions for the current turn. A recent chapter's "full prose" SHALL have any recognized GM notes (per the `gm-notes` capability) stripped before it is rendered into the context, so an out-of-fiction GM note never enters generation.

#### Scenario: Active entities included
- **WHEN** context is assembled for a story with both active and inactive entities
- **THEN** all active entities appear with their full `data`, and inactive entities do not

#### Scenario: Recent chapters included
- **WHEN** context is assembled with the recent-chapter count set to 3
- **THEN** the three most recent published chapters appear in full prose in chronological order

#### Scenario: Fewer chapters exist than requested
- **WHEN** a story has fewer published chapters than the configured recent count
- **THEN** all existing chapters are included without error

#### Scenario: GM note stripped from a recent chapter
- **WHEN** a recent chapter's prose contains a `**GM note …:**` block and that chapter is included in the assembled context
- **THEN** the chapter's prose in the context does not contain the GM note text, and the stored `chapters.prose` is unchanged
