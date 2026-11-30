## ADDED Requirements

### Requirement: Pre-filter decides whether the moderator is called

Under `passes.moderation = 'prefilter'`, the system SHALL run a term and pattern pre-filter on every submission of a turn after `begin_turn_moderation` has captured the claim. When nothing trips, it SHALL record a `pass` verdict through `complete_turn_moderation` with reason `prefilter` and make no model call. When anything trips, it SHALL call the existing `moderator` role with `moderationResultSchema` and include the matched terms as context. When the key is absent or `model`, moderation MUST behave as today.

#### Scenario: Clean turn

- **WHEN** prefilter mode is on and no submission matches any term or pattern
- **THEN** a pass verdict with reason `prefilter` is recorded through `complete_turn_moderation` and no moderator call or usage row is created

#### Scenario: Tripped turn

- **WHEN** a submission matches a term from the story's rating pack
- **THEN** the moderator is called and its verdict is recorded as today

### Requirement: Pre-filter inputs come from the frozen claim

The pre-filter SHALL read the content rating and the per-story terms from the turn's frozen `moderation_config` (captured by `begin_turn_moderation`), never from the live `stories` row or the live terms table. A claim without a `moderation_terms` key, such as one captured before the terms migration, MUST mean the rating pack alone. A retry of a turn whose submission hash is unchanged SHALL see the same terms it saw first.

#### Scenario: Terms edited after the claim

- **WHEN** a GM adds a term after a turn's claim was captured and that turn is retried with unchanged submissions
- **THEN** the retry's pre-filter uses the terms frozen in the claim, without the new term

#### Scenario: Old claim without terms

- **WHEN** a turn's `moderation_config` has no `moderation_terms` key
- **THEN** the pre-filter uses the rating pack alone and does not throw

### Requirement: Term packs are keyed by content rating

Term packs SHALL be data keyed by content rating (`everyone`, `teen`, `mature`). A lower rating MUST include every term of the higher ratings. The `mature` pack MUST keep the hard categories. Text MUST be normalised for case, Unicode compatibility form and common character substitutions before matching. Packs MUST NOT be keyed by genre or universe, and the existing no-genre-literals test MUST cover the pack files.

#### Scenario: Obfuscated term

- **WHEN** a submission spells a pack term with digit substitutions
- **THEN** the normalised text matches and the filter trips

### Requirement: Pre-filter failure fails toward the model

If the pre-filter throws, the system MUST treat the submissions as tripped and call the moderator. The moderator's existing failure behaviour MUST be unchanged: one retry on invalid output, then fail open to `flag` with `degraded` set only on `StructuredOutputError`; any other moderator error (budget, network, timeout) SHALL stay retryable through `fail_turn_moderation` and MUST NOT publish the turn. Fail-open is deliberately not widened: widening it would let unmoderated text generate during a provider outage, while the retryable path loses nothing because submissions persist.

#### Scenario: Pre-filter throws

- **WHEN** the pre-filter raises an exception
- **THEN** the moderator call is made for the turn

#### Scenario: Moderator invalid twice

- **WHEN** a tripped turn's moderator output is invalid twice
- **THEN** the turn is flagged as degraded, as today

#### Scenario: Moderator network error

- **WHEN** a tripped turn's moderator call fails with a network error
- **THEN** the turn stays failed and retryable through `fail_turn_moderation`, and no chapter is generated

### Requirement: Per-story terms live in a GM-only table

Extra per-story terms SHALL be stored in a `story_moderation_terms` table (one row per story, a jsonb array of at most 200 strings), created by migration from `drafts/story_moderation_terms.sql`. Row-level security MUST be enabled in that same migration; select MUST be allowed only through `can_read_private_story(story_id)` (owner or GM); insert, update and delete by `authenticated` MUST be refused by policy. Writes SHALL go only through the server-side owner/GM settings action using the service-role client. The terms MUST NOT be stored as a column on `stories`. The same migration SHALL replace `begin_turn_moderation`, keeping its signature, so that the captured claim includes `moderation_terms` (an empty array when the story has no row).

#### Scenario: GM adds a term

- **WHEN** a GM saves an extra term in Settings
- **THEN** turns claimed afterwards trip the pre-filter on submissions containing that term

#### Scenario: Player cannot read terms

- **WHEN** a player member selects from `story_moderation_terms` for their story
- **THEN** zero rows are returned

#### Scenario: Player cannot write terms

- **WHEN** a player calls the settings action to change moderation terms
- **THEN** the action is refused and the table is unchanged

#### Scenario: Claim captures terms

- **WHEN** `begin_turn_moderation` locks a turn for a story with a terms row
- **THEN** the turn's `moderation_config.moderation_terms` equals that row's terms
