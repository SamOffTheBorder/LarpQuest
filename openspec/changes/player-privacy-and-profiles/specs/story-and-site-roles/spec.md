## ADDED Requirements

### Requirement: Story roles and site roles are separate
Story roles SHALL remain `owner`, `gm`, `player` and `spectator` in `story_members`. Site-level roles SHALL be stored in a separate `site_roles` table with values `admin` and `moderator`, created with its RLS in the migration that first uses it. Authorization checks MUST use separate helpers for story roles and site roles, and no column MUST combine them.

#### Scenario: Story owner has no site role
- **WHEN** a story owner without a `site_roles` row calls a site-moderation RPC
- **THEN** the call is refused

#### Scenario: Site role not client-writable
- **WHEN** an authenticated user inserts into `site_roles`
- **THEN** the insert is refused

### Requirement: Site roles grant no story-content access
A site `admin` or `moderator` MUST NOT gain read access to story chapters, entities, submissions, private notes or private sheet values through that role. Their powers SHALL be limited to site moderation actions such as clearing an avatar.

#### Scenario: Moderator reads private notes
- **WHEN** a moderator who is not a member of a story queries its notes
- **THEN** no rows are returned

### Requirement: Creator stays a capability
The streaming "creator mode" SHALL remain the `profiles.creator_enabled` capability flag and MUST NOT be modelled as a story or site role. The settings UI SHALL label it "Creator mode (streaming features)".

#### Scenario: Creator label
- **WHEN** a user opens creator settings
- **THEN** the switch is labelled "Creator mode (streaming features)"
