## ADDED Requirements

### Requirement: Combined creator link storage
The system SHALL store viewer and overlay token hashes in one creator_viewer_links row per story/creator, generate independent 32-byte raw tokens returned once, and rotate/revoke without deletion. Audience joins MUST bind creator/story/current viewer token and MUST NOT create membership. Token lookup MUST preserve hashed storage and fixed-length constant-time comparison; existing raw share tokens MUST NOT become the pattern for new token storage.

#### Scenario: Viewer link rotated
- **WHEN** the creator rotates their viewer link
- **THEN** old audience sessions are denied on subsequent requests, overlay remains independent, and polls/results are not cancelled or rewritten

### Requirement: Casual-repeat protection and optional account requirement
Anonymous signed-cookie voting SHALL be default, explicitly described as casual-repeat protection only. Each creator's member settings SHALL include requireSignIn=false by default, frozen per poll at open. Account mode MUST require validated StoryForge identity plus active audience authorization. Scoped voter digests MUST exclude token generation so rotation/rejoin does not issue another ballot to the same retained identity.

#### Scenario: Same browser rejoins after rotation
- **WHEN** a browser that voted joins the replacement viewer link and votes again on that poll
- **THEN** the same scoped digest matches the original ballot and cannot add a second vote

#### Scenario: Strict mode
- **WHEN** an unsigned-in viewer attempts a vote on a require-sign-in poll
- **THEN** the request requires sign-in without inserting a vote

#### Scenario: Toggle changes during a poll
- **WHEN** the creator changes requireSignIn after poll opening
- **THEN** the current poll retains its frozen setting and future polls use the new value

### Requirement: Token and public-input boundaries
Join/read/vote requests SHALL validate signed cookies, active token and creator permissions; POSTs MUST enforce same-origin CSRF checks. Responses MUST use no-store/no-referrer and redact token URLs from logs. Viewers SHALL submit option identifiers only; viewer free text MUST NOT reach a model. The public response MUST be the explicit design section 4 DTO with exact nested keys, no chapter association or private story loader.

#### Scenario: Secret sentinel in loaded DB row
- **WHEN** a poll row includes extra GM-note, rules, scene, entity or credential sentinel fields
- **THEN** viewer serialization includes only title, options, tallies and status with the specified nested keys and none of the sentinels
