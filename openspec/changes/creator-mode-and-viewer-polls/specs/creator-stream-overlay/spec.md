## ADDED Requirements

### Requirement: Allow-listed read-only OBS page
The overlay SHALL use its independent hashed token in creator_viewer_links and the exact public DTO in design section 4: title, options [{id,text}], tallies [{optionId,count}], status. It MUST expose no chapter/GM-note/private-rule/entity/submission/identity field, grant no voting or membership, and render escaped text in a scalable transparent 1280x720 OBS view. Static UI SHALL label votes advisory.

#### Scenario: Overlay DTO sentinel test
- **WHEN** a source DB row contains private story fields
- **THEN** serialization has exactly the four allow-listed top-level keys and specified nested keys with no private values

### Requirement: Authorized snapshot refresh
Viewer/overlay snapshots SHALL poll every two seconds until terminal state, revalidate current token and creator permissions, and lazily close due polls. Revoked access MUST clear rendered content; transient failure SHALL show unavailable. Dice and third-party resources SHALL remain absent.

#### Scenario: Overlay revoked
- **WHEN** OBS refreshes after overlay revocation
- **THEN** it receives denied/not-found and clears prior poll content without cancelling the underlying poll
