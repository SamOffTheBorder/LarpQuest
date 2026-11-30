## ADDED Requirements

### Requirement: Deterministic matcher compares published prose with GM-only text

The system SHALL provide a pure matcher that compares a chapter's published prose with GM-only source segments and a public reference corpus, using three tiers: a verbatim normalized span of at least 24 characters, a stemmed content n-gram absent from the public corpus, and a capitalized anchor term absent from the public corpus. The matcher MUST make no model call. Every weight, threshold and limit SHALL live in one constants module with a `MATCHER_VERSION`.

#### Scenario: Verbatim private span flags
- **WHEN** published prose contains a normalized span of 24 or more characters, with at least two non-stopword tokens, that appears in a private segment and not in the public corpus
- **THEN** the matcher returns a finding with tier `verbatim` for that segment

#### Scenario: Private phrase flags
- **WHEN** a prose window shares a stemmed 3-to-6-token n-gram with at least two content stems with a private segment, and that n-gram does not occur in the public corpus
- **THEN** the window scores at least the flag threshold and the matcher returns a finding with tier `phrase`

#### Scenario: Single one-off anchor does not flag
- **WHEN** a prose window shares exactly one capitalized anchor term with a private segment and that term appears in only one private segment
- **THEN** the matcher returns no finding for that window

#### Scenario: Two anchors in one window flag
- **WHEN** a prose window shares two distinct anchor terms with the same private segment
- **THEN** the matcher returns one finding with tier `anchor`

#### Scenario: Entity names are never anchors
- **WHEN** a capitalized term from private text is also the name of an entity in the story
- **THEN** the term is in the public corpus and never counts as an anchor

#### Scenario: Paraphrase is a stated limit
- **WHEN** prose restates a private fact using none of the private wording
- **THEN** the matcher returns no finding, and the GM panel's clean state reads "No wording from GM-only material found" rather than claiming there is no leak

### Requirement: Findings carry offsets and a stable suppression key

Each finding SHALL carry `sourceKind`, `sourceRef`, span offsets into the published prose, a score, the highest tier, at most 12 matched stems of at most 64 characters, and `suppressionKey = sha256(sourceKind | sourceRef | sorted matched stems)`. A `sourceRef` MUST be an identifier or a field-and-index reference and MUST NOT contain source text. Findings SHALL be parsed through a Zod schema before they are written.

#### Scenario: Suppression key ignores term order
- **WHEN** two findings have the same source kind, source reference and matched stems in a different order
- **THEN** their suppression keys are equal

#### Scenario: Offsets survive GM-note masking
- **WHEN** the prose contains a GM-note paragraph before the matched passage
- **THEN** the note is masked with spaces and the finding's offsets index the matched passage in the original prose

### Requirement: Sources and languages resolve through dispatch tables

GM-only sources SHALL be chosen through a registry keyed by source kind, with `universe_private_canon` and `gm_rule` on by default, `arc_direction` off by default, and `player_private_note` reserved. Stopwords and suffix rules SHALL be language data keyed by a language code, defaulting to `en`. The matcher, registry and language modules MUST contain no conditional on genre, universe or media type.

#### Scenario: Off-by-default source is not read
- **WHEN** a story has unfired arc beats and has not enabled the `arc_direction` source
- **THEN** no arc beat text is loaded or matched

#### Scenario: Thrown loader becomes an error result
- **WHEN** a source loader throws
- **THEN** the check returns an error result and does not throw into the caller

#### Scenario: No genre branch in the check
- **WHEN** the source scan test reads the matcher, registry and language modules
- **THEN** it finds no genre, universe or media identifier used in a condition

### Requirement: The public corpus excludes earlier chapters

The public reference corpus SHALL consist of public universe canon, public rule text, entity names and public descriptions, and the story premise. Previously published chapters MUST NOT be part of it.

#### Scenario: An earlier leak does not become public
- **WHEN** a private phrase appeared in chapter 3 and appears again in chapter 4
- **THEN** chapter 4 is still flagged unless a GM dismissed the finding for the whole story

### Requirement: The check runs after publication and never blocks

The check SHALL run in the post-publish slot after the chapter is committed, and again after a successful GM edit or revision, each time inside its own error handling. It MUST NOT block, delay or reverse publication, MUST NOT feed the narrator retry addendum, and MUST NOT run on the pre-publication draft in v1. On error it SHALL log only the chapter id and error class.

#### Scenario: A failing check leaves the chapter published
- **WHEN** the check throws after a chapter is published
- **THEN** the chapter stays published, the turn returns its normal result, and the log line contains no prose or private text

#### Scenario: Edit triggers a re-check
- **WHEN** a GM edits a chapter's prose successfully
- **THEN** the check runs again for that chapter and the earlier open findings become superseded

#### Scenario: GM backfill of older chapters
- **WHEN** a GM presses "Check older chapters"
- **THEN** the system checks at most 25 chapters that have no check row or a stale one, and checks nothing during page render

### Requirement: Per-story switch with a free default

`model_config.passes.gm_content_check` SHALL accept `'off'`, `'terms'` or `'terms_validator'`, and an absent key SHALL mean `'terms'`. When no enabled source has content, the check SHALL return before building any index, perform no extra reads and write no rows. In `terms` mode the check MUST make no model call and write no `usage_log` row.

#### Scenario: Off does nothing
- **WHEN** a story sets `gm_content_check` to `off` and a chapter is published
- **THEN** the check module is not called

#### Scenario: Story without GM-only material costs nothing
- **WHEN** a story with the default setting has no private canon, no GM-only rules and no other enabled source content
- **THEN** the check is skipped with no reads beyond the turn's existing loads and no check or flag rows

#### Scenario: Default mode makes no model call
- **WHEN** a chapter is checked in `terms` mode
- **THEN** no model is called and no `usage_log` row is written by the check

### Requirement: Optional validator fold-in never adds a call or a stub

When a story uses `terms_validator`, the system SHALL add the rule `standard.gm_only_disclosure` at `warn` severity to the private validator batch only when that batch already runs. Its findings MUST NOT appear in the member validation report, not even as a stub, MUST NOT enter the retry addendum, and SHALL be written to the manager-only flag store after publication with tier `validator`. This mode MUST NOT be offered in settings until the owner has reviewed the paid test results.

#### Scenario: No private batch, no extra call
- **WHEN** a story uses `terms_validator` and the private validator batch would not run for a turn
- **THEN** no model call is added for the check

#### Scenario: Validator finding leaves no member trace
- **WHEN** the private validator batch reports `standard.gm_only_disclosure`
- **THEN** the member validation report contains no entry, stub or count for that rule and the finding is recorded only in the manager-only flag store
