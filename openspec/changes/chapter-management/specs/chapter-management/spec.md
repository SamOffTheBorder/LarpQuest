## ADDED Requirements

### Requirement: Chapter archive and restore

An owner of a story SHALL be able to archive a published chapter, and SHALL be able to restore an archived chapter to exactly its pre-archive state. Archiving MUST NOT modify the chapter's `prose`, `turn_number`, `entity_history` rows, or applied entity state — it only sets an `archived_at` timestamp and the archiving user, and (as a derived value, not chapter state) MAY move `stories.current_turn`. An archived chapter MUST be excluded from the story's reading flow, export, share view, and full-text search, for every member including the owner, exactly as a hidden chapter is excluded from non-managers. While a chapter is archived, `stories.current_turn` SHALL be the highest `turn_number` across the story's `turns` and its **non-archived** chapters, so hiding a trailing chapter steps the counter back; restoring the chapter SHALL recompute `current_turn` and return the counter to include it. Archive and restore MUST be rejected for any user who is not the story owner.

#### Scenario: Owner archives a chapter

- **WHEN** the story owner archives a published chapter
- **THEN** the system SHALL set `archived_at` and `archived_by`, leave `prose`, `turn_number`, entity history, and entity state unchanged, and stop returning the chapter from the chapter list, export, share view, and search

#### Scenario: Owner restores an archived chapter

- **WHEN** the story owner restores an archived chapter
- **THEN** the system SHALL clear `archived_at` and `archived_by` and return the chapter to the reading flow in its original `turn_number` position with its prose and entity effects intact

#### Scenario: Archiving the trailing chapter steps current_turn back

- **WHEN** the story owner archives the chapter whose `turn_number` equals `stories.current_turn`, with no open turn at a higher number
- **THEN** `stories.current_turn` SHALL drop to the highest `turn_number` among the story's `turns` and non-archived chapters, and restoring that chapter SHALL raise `current_turn` back to include it

#### Scenario: Non-owner attempts to archive

- **WHEN** a user who is not the story owner requests to archive or restore a chapter
- **THEN** the system SHALL reject the request

#### Scenario: Archiving does not touch entity history

- **WHEN** a chapter that applied entity diffs is archived
- **THEN** those `entity_history` rows and the current entity `data` SHALL be unchanged, and rolling the chapter back afterward SHALL still be possible

### Requirement: Per-story chapter archive view

The system SHALL provide a per-story view, accessible only to the story owner, that lists the story's archived chapters and its orphaned turn rows. An orphaned turn row is a `turns` row in state `published` whose corresponding `chapters` row has been purged. From this view the owner SHALL be able to restore an archived chapter and SHALL be able to permanently delete (purge) an archived chapter or an orphaned turn row.

#### Scenario: Owner opens the archive view

- **WHEN** the story owner opens the archive view for a story
- **THEN** the system SHALL list every chapter with `archived_at` set and every `published` turn row with no matching chapter, and SHALL offer restore and purge actions

#### Scenario: Non-owner opens the archive view

- **WHEN** a member who is not the owner requests the archive view
- **THEN** the system SHALL reject the request

#### Scenario: Empty archive

- **WHEN** the story has no archived chapters and no orphaned turn rows
- **THEN** the archive view SHALL render an empty state and offer no purge or restore actions

### Requirement: Chapter purge

The system SHALL permanently delete a chapter on the owner's explicit request. Purge MUST first reverse every entity diff the chapter applied that a later change has not since touched, writing a compensating `entity_history` row per reversal (append-only — no original row is deleted or rewritten); a field a later change has since moved MUST be reported as a conflict and left unchanged. Purge MUST then delete the `chapters` row, allowing its dependent extraction-queue, memory-queue, story-report, and media rows to cascade, while `entity_history.chapter_id` is set to null so the ledger survives. In the same transaction, purge MUST delete the `turns` row at that chapter's `turn_number` when no other chapter shares that number, so a subsequently opened turn takes the freed number with no separate orphan-turn cleanup step; an orphaned `turns` row from any other cause still appears in the archive view for manual deletion. Purge MUST then recompute `stories.current_turn` as the highest remaining `turn_number` across the story's `turns` and `chapters`. Purge MUST be rejected for any user who is not the story owner. Purge SHALL be reachable only from the archive view — a chapter MUST be archived before it can be purged.

#### Scenario: Owner purges an archived chapter with clean diffs

- **WHEN** the owner purges an archived chapter whose applied fields no later change has touched
- **THEN** the system SHALL write a compensating history row restoring each field, delete the chapter row and cascade its dependent rows, null out `chapter_id` on the surviving history rows, delete the matching `turns` row when no other chapter holds its number, recompute `current_turn`, and report the number of fields reversed

#### Scenario: Purge encounters a field changed by a later chapter

- **WHEN** the owner purges a chapter that set a field a later chapter has since changed
- **THEN** the system SHALL leave that field at its current value, count it as a conflict, and still purge the chapter and reverse the fields that were safe to reverse

#### Scenario: Purging a chapter leaves no gap in the turn sequence

- **WHEN** the owner purges an archived chapter and no open turn or other chapter holds its `turn_number`
- **THEN** that `turns` row SHALL be deleted in the same operation, `stories.current_turn` SHALL be recomputed, and a subsequently opened turn SHALL take the freed number without the owner deleting an orphaned turn row

#### Scenario: Purging a chapter whose turn number an open turn still holds

- **WHEN** the owner purges an archived chapter whose `turn_number` is also held by a non-`published` `turns` row (an open or generating turn)
- **THEN** the chapter is purged and that `turns` row is left intact, since it is not an orphan

#### Scenario: Non-owner attempts to purge

- **WHEN** a user who is not the story owner requests a purge
- **THEN** the system SHALL reject the request

#### Scenario: Purge is refused for a non-archived chapter

- **WHEN** a purge is requested for a chapter that is not archived
- **THEN** the system SHALL reject the request and direct the owner to archive it first

### Requirement: Orphaned turn row deletion

From the archive view, the story owner SHALL be able to permanently delete an orphaned turn row — a `published` `turns` row with no matching `chapters` row — so its turn number becomes available for a new turn. Deleting an orphaned turn row MUST NOT be offered for a turn that still has a chapter, and MUST be rejected for any user who is not the story owner. This action remains available for orphaned turn rows that predate the automatic cleanup in purge, or that arise from any cause other than a purge.

#### Scenario: Owner deletes an orphaned turn row

- **WHEN** the owner deletes an orphaned turn row from the archive view
- **THEN** the `turns` row SHALL be deleted, `stories.current_turn` SHALL be recomputed, and its turn number SHALL become available to the next opened turn

#### Scenario: Deletion refused for a turn that still has a chapter

- **WHEN** deletion of a turn row is requested while a `chapters` row still shares its `story_id` and `turn_number`
- **THEN** the system SHALL reject the request

#### Scenario: Non-owner attempts to delete an orphaned turn row

- **WHEN** a user who is not the story owner requests deletion of an orphaned turn row
- **THEN** the system SHALL reject the request
