## MODIFIED Requirements

### Requirement: Context assembly contents
The assembled context SHALL include the compressed canon bible (per the universe version's `context_policy.canon_compression`), the story's tone and style directives, every entity with status `active`, the world ledger, the last N chapters in full prose, the top-K retrieved chapter or arc summaries by vector similarity to the current turn's input, the current turn's scene setup, all submissions for the current turn, and — for each submission that carries a character — a rendered player-choice line pairing that character's name with its submitted action text. When the story has a GM-authored arc plan (per the `world-authoring` capability), the assembled context SHALL also include a story-direction section listing every arc the GM has marked `active`, in plan order — whole-story plot arcs and per-character arcs alike, with no per-track winnowing. For each active arc the section carries its name, summary, main-character list, kind, and track; when more than one arc is active the section MUST make clear those arcs run in parallel. When no arc is marked `active`, no story-direction section is included. This section is narrator context only and MUST NOT be presented as an instruction to force any arc to begin. A recent chapter's "full prose" SHALL have any recognized GM notes (per the `gm-notes` capability) stripped before it is rendered into the context.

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

#### Scenario: Story direction lists every active arc
- **WHEN** context is assembled for a story whose arc plan has three arcs marked `active` and two left planned
- **THEN** the prompt's story-direction section contains exactly the three active arcs, each with its name, summary, main characters, kind, and track, and states they run in parallel

#### Scenario: A single active arc omits the parallel line
- **WHEN** context is assembled for a story whose arc plan has exactly one `active` arc
- **THEN** the story-direction section contains that arc and no "run in parallel" line

#### Scenario: A planned (inactive) arc is not rendered
- **WHEN** context is assembled for a story whose arc plan has an arc with `active` unset
- **THEN** that arc does not appear in the story-direction section

#### Scenario: No active arc means no section
- **WHEN** context is assembled for a story whose arc plan exists but has no arc marked `active`
- **THEN** the prompt contains no story-direction section and is otherwise unchanged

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
