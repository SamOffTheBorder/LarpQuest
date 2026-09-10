## MODIFIED Requirements

### Requirement: Publication precedes extraction
A chapter SHALL be published as soon as generation and persistence succeed. Extraction MUST run after publication and MUST NOT be able to block, delay, or reverse it. For a successfully published narrator-generated chapter, the system SHALL record the elapsed generation duration on the chapter as a post-publication diagnostic; failure to save that diagnostic MUST NOT block, delay, reverse, or fail publication.

#### Scenario: Extraction fails
- **WHEN** state extraction fails or returns unparseable output for a published chapter
- **THEN** the chapter remains published and readable, and extraction is queued for retry

#### Scenario: Extraction is slow
- **WHEN** extraction has not yet completed
- **THEN** the chapter is already visible to readers, marked as having state updates pending

#### Scenario: Successful extraction
- **WHEN** extraction succeeds
- **THEN** the resulting diffs are applied per the entity-state rules and the chapter's `extracted_diffs` is populated

#### Scenario: Duration diagnostic write fails
- **WHEN** the chapter has been successfully published but saving its measured generation duration fails
- **THEN** the chapter stays published and readable, extraction remains queued, and the duration failure is treated only as a diagnostic error

