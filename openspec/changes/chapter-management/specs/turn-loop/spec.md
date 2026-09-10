## MODIFIED Requirements

### Requirement: Publication precedes extraction
A chapter SHALL be published as soon as generation and persistence succeed. Extraction MUST run after publication and MUST NOT be able to block, delay, or reverse it. The same rule applies to re-extraction: when an already-published chapter's `prose` is edited in place (per the `chapter-management` capability), the edited prose SHALL be saved and readable immediately, `extraction_status` SHALL be set to `pending`, re-extraction SHALL be enqueued, and that re-extraction MUST NOT be able to block, delay, or reverse the saved edit.

#### Scenario: Extraction fails
- **WHEN** state extraction fails or returns unparseable output for a published chapter
- **THEN** the chapter remains published and readable, and extraction is queued for retry

#### Scenario: Extraction is slow
- **WHEN** extraction has not yet completed
- **THEN** the chapter is already visible to readers, marked as having state updates pending

#### Scenario: Successful extraction
- **WHEN** extraction succeeds
- **THEN** the resulting diffs are applied per the entity-state rules and the chapter's `extracted_diffs` is populated

#### Scenario: In-place edit re-queues extraction without blocking the save
- **WHEN** an owner or GM edits a published chapter's prose in place, by hand or by narrator revision
- **THEN** the edited prose is saved on the same chapter row and turn number, `extraction_status` becomes `pending`, re-extraction is enqueued, and the save returns without waiting for or being reversible by that re-extraction

#### Scenario: Re-extraction after an edit fails
- **WHEN** the re-extraction queued by an in-place edit fails or returns unparseable output
- **THEN** the edited chapter remains published and readable, and re-extraction is queued for retry
