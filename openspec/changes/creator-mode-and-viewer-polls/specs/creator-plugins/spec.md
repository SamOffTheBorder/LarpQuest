## ADDED Requirements

### Requirement: Creator capability and settings use existing rows
The system SHALL store creator_enabled on profiles and strictly schema-validated creator_settings on the creator's story_members row, without adding a story role. Only the account user SHALL change capability; settings writes MUST preserve existing role/member authorization and prevent creator self-approval of protected story broadcast consent.

#### Scenario: Creator changes settings
- **WHEN** an enabled player saves valid settings for their membership
- **THEN** their preferences change without changing story role, another membership or protected approval

### Requirement: Registry-only plugin dispatch
The registry SHALL declare settings schemas/defaults/dependencies and dispatch hooks for viewer_links, viewer_polls, stream_overlay and optional phase-C twitch_polls. Settings MUST use strict Zod objects; malformed persisted settings MUST disable the affected feature. No branch on plugin slug outside the registry or on genre, universe or media type SHALL be introduced.

#### Scenario: Unknown setting or slug
- **WHEN** a caller provides an unregistered plugin or unknown settings property
- **THEN** validation rejects the write and existing effective permissions remain unchanged

### Requirement: Creator panel role visibility
The Creator mode button SHALL appear only for enabled creator accounts holding owner/gm/player membership. Spectators and nonmembers MUST see no button. Mutations MUST enforce current role/capability/story approval and entity control server-side. A/B SHALL run without Twitch credentials.

#### Scenario: Spectator creator
- **WHEN** a creator-enabled spectator visits the story
- **THEN** no Creator mode button appears and direct mutation requests are denied

#### Scenario: No Twitch configured
- **WHEN** A/B is enabled without Twitch environment variables
- **THEN** settings, links, site polls and overlay function with Twitch unavailable
