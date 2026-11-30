## ADDED Requirements

### Requirement: Export includes the profile character library

The account data export SHALL include the requesting user's `profile_characters` rows and the paths of their library images, and MUST NOT include any other user's library.

#### Scenario: Library in export
- **WHEN** a user with library characters requests an export
- **THEN** the export contains those characters and image paths

#### Scenario: Other users excluded
- **WHEN** another user also has library characters
- **THEN** none of theirs appear in the export
