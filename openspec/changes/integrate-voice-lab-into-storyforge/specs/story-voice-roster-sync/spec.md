## ADDED Requirements

### Requirement: Automatic story-scoped roster synchronization

An authorized StoryForge browser SHALL synchronize the current story's active
`character` entities to Voice Lab on workspace entry and when the workspace
regains focus, and SHALL provide an explicit Sync now action.

#### Scenario: First workspace visit

- **WHEN** a GM opens the integrated workspace for a story whose characters
  have not previously been synchronized on this machine
- **THEN** Voice Lab creates one story-linked local roster record for each
  active StoryForge character entity

#### Scenario: Same snapshot is synchronized again

- **WHEN** StoryForge sends the same story and entity IDs more than once
- **THEN** Voice Lab updates the existing links idempotently and creates no
  duplicate roster characters

#### Scenario: StoryForge page regains focus after an edit

- **WHEN** a StoryForge character was edited in another tab and the integrated
  workspace regains focus
- **THEN** it fetches and synchronizes a fresh authorized character snapshot

#### Scenario: Non-character entity exists

- **WHEN** a story contains an entity whose normalized type is not `character`
- **THEN** automatic Voice Lab roster synchronization does not create a speaker
  record for that entity

### Requirement: Stable linked identity

Voice Lab SHALL identify synchronized roster records by StoryForge story ID and
entity ID rather than display name, and SHALL preserve local voice data across
source identity updates.

#### Scenario: StoryForge character is renamed

- **WHEN** a linked StoryForge entity keeps its ID but receives a new name
- **THEN** Voice Lab updates the linked roster name while retaining its voice,
  samples, variants, tuning, aliases, appearance, and render history

#### Scenario: Two stories use the same character name

- **WHEN** different story/entity IDs share the same display name
- **THEN** Voice Lab maintains distinct linked roster records without merging
  their voice assets

#### Scenario: Unlinked local character has a matching name

- **WHEN** first synchronization finds a standalone Voice Lab character with
  the same name as a StoryForge character
- **THEN** Voice Lab creates a distinct stable linked record and does not claim
  or overwrite the standalone record by name

### Requirement: Explicit synchronization ownership

StoryForge SHALL remain authoritative for source IDs, linked character name,
source description, source type, source timestamp, and activity; Voice Lab
SHALL remain authoritative for local voice configuration and media. Voice Lab
SHALL NOT write its local fields into StoryForge entity state.

#### Scenario: Voice is assigned in the embedded workspace

- **WHEN** a GM assigns a preset, records samples, chooses a variant, or changes
  Voice Lab tuning for a linked character
- **THEN** the change is immediately available to Voice Lab rendering and is
  shown to StoryForge as local status without modifying Supabase entity data

#### Scenario: GM attempts to rename a linked record in Voice Lab

- **WHEN** the embedded roster displays a StoryForge-linked character
- **THEN** its StoryForge-owned name is read-only and the UI directs the GM to
  edit the source StoryForge entity

### Requirement: Non-destructive source lifecycle

Voice Lab SHALL retain links and local voice assets when a previously linked
StoryForge entity is absent or inactive, and SHALL reactivate the same linked
record if the source entity returns.

#### Scenario: Character disappears from a complete snapshot

- **WHEN** a newer complete StoryForge snapshot no longer contains a linked
  character
- **THEN** Voice Lab marks the link inactive for that story without deleting
  its local character, samples, variants, renders, or appearance data

#### Scenario: Character returns

- **WHEN** a later snapshot again contains the same story and entity ID
- **THEN** Voice Lab reactivates the existing link and preserves its local
  voice configuration

#### Scenario: Older snapshot arrives late

- **WHEN** a sync snapshot or entity update is older than the source timestamp
  already stored locally
- **THEN** Voice Lab does not overwrite the newer linked identity or activity

### Requirement: Story-scoped roster access

Voice Lab SHALL support story-scoped character queries for embedded operation
while retaining its current unscoped character query for standalone use.

#### Scenario: Embedded roster requests a story

- **WHEN** Voice Lab requests characters with a StoryForge story ID
- **THEN** the response contains active local characters linked to that story

#### Scenario: Standalone roster requests no story

- **WHEN** Voice Lab requests characters without a StoryForge story ID
- **THEN** the response retains the existing standalone all-character behavior

### Requirement: Linked speaker dispatch

Voice Lab SHALL prefer active story/entity links when dispatching StoryForge
chapter dialogue and SHALL retain its existing alias, name, and narrator
fallback behavior when no stable link resolves the speaker.

#### Scenario: Renamed linked character speaks

- **WHEN** a StoryForge chapter identifies a speaker by a linked source entity
  and that local character has an assigned voice
- **THEN** Voice Lab renders the line with the linked voice regardless of prior
  display-name changes

#### Scenario: No stable speaker link is available

- **WHEN** a chapter speaker cannot be resolved through an active story link
- **THEN** Voice Lab attempts its existing alias/name matching and otherwise
  uses the narrator fallback

### Requirement: Transactional and bounded local sync

Voice Lab SHALL validate and bound synchronization input, apply each accepted
story snapshot transactionally, restrict browser origins to configured local
StoryForge origins, and report failures without altering StoryForge state.

#### Scenario: Sync payload is invalid or exceeds bounds

- **WHEN** Voice Lab receives malformed identifiers, overlong fields, or more
  characters than the configured request bound
- **THEN** it rejects the request without partially changing the local roster

#### Scenario: SQLite synchronization fails

- **WHEN** a local database error occurs while applying a valid snapshot
- **THEN** Voice Lab rolls back the snapshot, StoryForge shows a recoverable
  sync error, and chapter publication remains unaffected

#### Scenario: Unapproved browser origin sends a sync request

- **WHEN** the request Origin is not a configured local StoryForge origin
- **THEN** Voice Lab rejects the mutating synchronization request
