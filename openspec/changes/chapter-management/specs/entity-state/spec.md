## MODIFIED Requirements

### Requirement: Rollback via history
The system SHALL be able to reverse every diff applied by a given chapter, restoring entities to their state before that chapter was published. The same reversal mechanism SHALL apply when a chapter is purged (permanently deleted) or when its `prose` is edited in place, per the `chapter-management` capability: every `entity_history` row originating from that chapter is reversed via new compensating rows rather than by deleting or rewriting the originals, and a field a later change has since touched is surfaced as a conflict rather than silently overwritten.

#### Scenario: Chapter is unpublished
- **WHEN** a user unpublishes a chapter
- **THEN** every `entity_history` row originating from that chapter is reversed in reverse chronological order, and the reversal itself is recorded as new history rows rather than by deleting the originals

#### Scenario: Entity changed after the chapter being rolled back
- **WHEN** a later chapter or manual edit has since changed a field that the rollback would restore
- **THEN** the system SHALL surface the conflict for the user to resolve rather than silently overwriting the newer value

#### Scenario: Chapter is purged
- **WHEN** the story owner purges an archived chapter
- **THEN** every still-clean `entity_history` row originating from that chapter is reversed via new compensating rows, any field a later change has since touched is left unchanged and reported as a conflict, and after the chapter row is deleted the surviving history rows keep their diffs with `chapter_id` set to null

#### Scenario: Chapter prose is edited in place
- **WHEN** an owner or GM edits a published chapter's prose by hand or by narrator revision
- **THEN** every still-clean `entity_history` row originating from that chapter is reversed via new compensating rows before re-extraction is enqueued, and any field a later change has since touched is left unchanged and reported as a conflict
