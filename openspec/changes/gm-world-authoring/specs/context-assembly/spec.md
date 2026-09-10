## MODIFIED Requirements

### Requirement: Context assembly contents
The assembled context SHALL include the compressed canon bible (per the universe version's `context_policy.canon_compression`), the story's tone and style directives, every entity with status `active`, the world ledger, the last N chapters in full prose, the top-K retrieved chapter or arc summaries by vector similarity to the current turn's input, the current turn's scene setup, all submissions for the current turn, and — for each submission that carries a character — a rendered player-choice line pairing that character's name with its submitted action text. When the story has a GM-authored arc plan (per the `world-authoring` capability), the assembled context SHALL also include a story-direction section derived from the plan's current arc — or, if none is marked current, the first arc with the smallest approximate distance — carrying that arc's name, summary, character list, kind, and approximate distance; this section is narrator context only and MUST NOT be presented as an instruction to force the arc to begin. A recent chapter's "full prose" SHALL have any recognized GM notes (per the `gm-notes` capability) stripped before it is rendered into the context.

#### Scenario: Active entities included
- **WHEN** context is assembled for a story with both active and inactive entities
- **THEN** all active entities appear with their full `data`, and inactive entities do not

#### Scenario: Recent chapters included
- **WHEN** context is assembled with the recent-chapter count set to 3
- **THEN** the three most recent published chapters appear in full prose in chronological order

#### Scenario: Fewer chapters exist than requested
- **WHEN** a story has fewer published chapters than the configured recent count
- **THEN** all existing chapters are included without error

#### Scenario: Player choices rendered for character submissions
- **WHEN** context is assembled for a turn with two submissions, each carrying a character
- **THEN** the prompt contains a player-choices section pairing each character's name with its submitted action text

#### Scenario: Story direction rendered when an arc plan exists
- **WHEN** context is assembled for a story whose arc plan marks "The Border Incident" as the current arc
- **THEN** the prompt contains a story-direction section with that arc's name, summary, characters, kind, and approximate distance

#### Scenario: No story-direction section without an arc plan
- **WHEN** context is assembled for a story with no arc plan
- **THEN** the prompt contains no story-direction section and is otherwise unchanged

#### Scenario: Retrieved summaries included by similarity
- **WHEN** context is assembled for a turn with `retrieved_chapters` set to K
- **THEN** the K chapter (or, for older history, arc) summaries with highest cosine similarity to the current turn's input are included, excluding any chapter already present in the RECENT section

#### Scenario: Canon bible compression follows policy
- **WHEN** the universe version's `context_policy.canon_compression` is `summary` or `rules_only`
- **THEN** the corresponding pre-computed compressed representation is included instead of the full canon bible

#### Scenario: GM note stripped from a recent chapter
- **WHEN** a recent chapter's prose contains a `**GM note …:**` block and that chapter is included in the assembled context
- **THEN** the chapter's prose in the context does not contain the GM note text, and the stored `chapters.prose` is unchanged

#### Scenario: Story without a pinned universe version uses default policy
- **WHEN** context is assembled for a story with no pinned universe version
- **THEN** assembly falls back to the documented default context policy (no retrieval bias distinction, full tone-directive behavior) exactly as Phase 1 behaved, so ungoverned stories are unaffected by this change
