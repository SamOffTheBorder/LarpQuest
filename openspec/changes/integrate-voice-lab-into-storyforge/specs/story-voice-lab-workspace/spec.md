## ADDED Requirements

### Requirement: In-story Voice Lab workspace

StoryForge SHALL provide owners and GMs with a Voice Lab destination inside an
accessible story, and SHALL deny that destination to players, spectators, and
non-members before returning story integration data.

#### Scenario: GM opens Voice Lab

- **WHEN** an owner or GM selects Voice Lab from a story
- **THEN** StoryForge displays that story's integrated Voice Lab workspace

#### Scenario: Unauthorized member requests the workspace

- **WHEN** a player, spectator, or non-member requests the story's Voice Lab
  destination directly
- **THEN** StoryForge denies access without returning the story's sync snapshot

### Requirement: Complete embedded Voice Lab interface

The integrated workspace SHALL present Voice Lab's existing Roster, Assign
preset, Record sample, Variants, Line player, Chapter, History, and Settings
screens inside StoryForge, and SHALL preserve standalone Voice Lab operation.

#### Scenario: Embedded workspace becomes ready

- **WHEN** the local Voice Lab UI and sidecar are available
- **THEN** the complete Voice Lab interface is usable inside the StoryForge
  page and is scoped to the current story

#### Scenario: Voice Lab opens standalone

- **WHEN** a user opens Voice Lab directly outside StoryForge
- **THEN** its existing unscoped interface and standalone roster remain usable

#### Scenario: User records or plays audio in the embedded workspace

- **WHEN** the browser grants microphone or autoplay permission to the local
  Voice Lab frame
- **THEN** Voice Lab can record samples and play audio without leaving the
  StoryForge story page

### Requirement: Local availability and recovery

StoryForge SHALL distinguish Voice Lab sidecar health, roster synchronization,
and embedded-UI readiness, and SHALL keep any failure isolated from normal
StoryForge operation.

#### Scenario: Both Voice Lab processes are unavailable

- **WHEN** the integrated workspace cannot reach the sidecar or receive the
  embedded UI readiness handshake within its timeout
- **THEN** StoryForge displays launcher guidance plus Retry and Open separately
  actions without blocking any story operation

#### Scenario: Sidecar is ready but UI is not

- **WHEN** the sidecar health check succeeds but the embedded Voice Lab UI does
  not become ready
- **THEN** StoryForge reports the UI failure separately and preserves the last
  successful roster synchronization

#### Scenario: Retry succeeds

- **WHEN** the GM starts Voice Lab and activates Retry
- **THEN** StoryForge repeats the bounded health, sync, and readiness sequence
  and displays the workspace after success

### Requirement: Narrow embedded communication

The StoryForge parent and embedded Voice Lab UI SHALL exchange only validated
integration messages with an exact expected local origin and matching opaque
story ID, and SHALL NOT forward StoryForge credentials to Voice Lab.

#### Scenario: Valid readiness message arrives

- **WHEN** the configured Voice Lab origin sends a readiness message containing
  the currently open story ID
- **THEN** StoryForge marks the embedded UI ready

#### Scenario: Unexpected origin or story sends a message

- **WHEN** a readiness message has a different origin or story ID
- **THEN** StoryForge ignores it and does not expose credentials or story data
