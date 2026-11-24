## ADDED Requirements

### Requirement: Pre-filter decides whether the moderator is called

Under `passes.moderation = 'prefilter'`, the system SHALL run a term and pattern pre-filter on every submission. When nothing trips, it SHALL record a `pass` verdict with reason `prefilter` through the existing moderation RPCs and make no model call. When anything trips, it SHALL call the existing `moderator` role with `moderationResultSchema` and include the matched terms as context. When the key is absent or `model`, moderation MUST behave as today.

#### Scenario: Clean turn

- **WHEN** prefilter mode is on and no submission matches any term or pattern
- **THEN** a pass verdict is recorded and no moderator call or usage row is created

#### Scenario: Tripped turn

- **WHEN** a submission matches a term from the story's rating pack
- **THEN** the moderator is called and its verdict is recorded as today

### Requirement: Term packs are keyed by content rating

Term packs SHALL be data keyed by content rating (`everyone`, `teen`, `mature`). A lower rating MUST include every term of the higher ratings. The `mature` pack MUST keep the hard categories. Text MUST be normalised for case, Unicode compatibility form and common character substitutions before matching. Packs MUST NOT be keyed by genre or universe.

#### Scenario: Obfuscated term

- **WHEN** a submission spells a pack term with digit substitutions
- **THEN** the normalised text matches and the filter trips

### Requirement: Pre-filter failure fails toward the model

If the pre-filter throws, the system MUST treat the submissions as tripped and call the moderator. The moderator's existing behaviour MUST be unchanged: one retry on invalid output, then fail open to `flag` with `degraded` set.

#### Scenario: Pre-filter throws

- **WHEN** the pre-filter raises an exception
- **THEN** the moderator call is made for the turn

#### Scenario: Moderator invalid twice

- **WHEN** a tripped turn's moderator output is invalid twice
- **THEN** the turn is flagged as degraded, as today

### Requirement: Optional per-story terms

The system MAY store extra per-story terms in a nullable `stories.moderation_terms` jsonb array, added by migration from `drafts/stories_moderation_terms.sql`. Only the owner or GM settings action SHALL write it. Null MUST mean the rating pack alone.

#### Scenario: GM adds a term

- **WHEN** a GM saves an extra term in Settings
- **THEN** later submissions containing that term trip the pre-filter

#### Scenario: Player cannot write terms

- **WHEN** a player calls the settings action to change moderation terms
- **THEN** the action is refused
