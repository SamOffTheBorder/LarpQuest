## MODIFIED Requirements

### Requirement: Context assembly contents
The assembled context SHALL include the compressed canon bible (per the universe version's `context_policy.canon_compression`), the story's tone and style directives, every entity with status `active`, the world ledger, the last N chapters in full prose, the top-K retrieved chapter or arc summaries by vector similarity to the current turn's input, the current turn's scene setup, and all submissions for the current turn. The Story Direction section SHALL be derived from the story's live arcs. For narration, the Story Direction section SHALL include every live arc regardless of `visibility`, plus any `armed` beat on those arcs. For every player-facing assembly path — recap, chapter or arc summaries, and end-of-chapter options — the Story Direction section SHALL exclude arcs whose `visibility` is `gm_private` and SHALL exclude every beat that is not `fired`.

#### Scenario: Active entities included
- **WHEN** context is assembled for a story with both active and inactive entities
- **THEN** all active entities appear with their full `data`, and inactive entities do not

#### Scenario: Recent chapters included
- **WHEN** context is assembled with the recent-chapter count set to 3
- **THEN** the three most recent published chapters appear in full prose in chronological order

#### Scenario: Fewer chapters exist than requested
- **WHEN** a story has fewer published chapters than the configured recent count
- **THEN** all existing chapters are included without error

#### Scenario: Retrieved summaries included by similarity
- **WHEN** context is assembled for a turn with `retrieved_chapters` set to K
- **THEN** the K chapter (or, for older history, arc) summaries with highest cosine similarity to the current turn's input are included, excluding any chapter already present in the RECENT section

#### Scenario: Canon bible compression follows policy
- **WHEN** the universe version's `context_policy.canon_compression` is `summary` or `rules_only`
- **THEN** the corresponding pre-computed compressed representation is included instead of the full canon bible

#### Scenario: Story without a pinned universe version uses default policy
- **WHEN** context is assembled for a story with no pinned universe version
- **THEN** assembly falls back to the documented default context policy (no retrieval bias distinction, full tone-directive behavior) exactly as Phase 1 behaved, so ungoverned stories are unaffected by this change

#### Scenario: Narrator direction includes a private live arc and its armed beat
- **WHEN** context is assembled for narration and a `gm_private` arc is live with an `armed` beat
- **THEN** the Story Direction section includes that arc and that beat

#### Scenario: Player-facing direction excludes private arcs and unfired beats
- **WHEN** a recap or end-of-chapter options are assembled for a story with a live `gm_private` arc and a live `shared` arc that has an `armed` beat
- **THEN** the resulting direction reflects only the `shared` arc and makes no reference to the `armed` beat or the private arc

#### Scenario: Private-arc stripping is a single function
- **WHEN** any player-facing path needs the story's arc direction
- **THEN** it obtains it through one named stripping function, the same structural approach used to strip GM notes from chapter prose
