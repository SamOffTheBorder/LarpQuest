## ADDED Requirements

### Requirement: Manager-only check and flag tables

The system SHALL store check runs in `chapter_gm_content_checks` (one row per chapter, holding `prose_sha256`, `sources_sha256`, `matcher_version`, `mode` and `checked_at`) and findings in `chapter_gm_content_flags` (one row per finding, with status `open`, `dismissed` or `superseded`). Both tables SHALL be created with RLS enabled in the same migration, with a composite foreign key to `chapters(id, story_id)`, a select policy of `can_read_private_story(story_id)` for `authenticated`, and no insert, update or delete policy. `anon` MUST have no privilege on either table and `authenticated` MUST have select only.

#### Scenario: Owner and GM can read
- **WHEN** the story owner or a GM of the story selects from either table
- **THEN** they see the rows for that story

#### Scenario: Player and outsider read nothing
- **WHEN** a player in the same story or a member of another story selects from either table
- **THEN** zero rows are returned

#### Scenario: Browser writes are refused
- **WHEN** any authenticated user, a GM included, tries to insert, update or delete a row directly
- **THEN** the database refuses with insufficient privilege

#### Scenario: Clean check is distinguishable from never checked
- **WHEN** a chapter is checked and nothing matches
- **THEN** a check row exists for the chapter and no open flag rows do

### Requirement: Writes go through service-role-only functions

Findings SHALL be written only by `record_gm_content_check`, and status changes only by `set_gm_content_flag_status`. Both functions MUST be executable by the service role only. `set_gm_content_flag_status` MUST verify through `story_members` that the acting user is the owner or a GM before changing a row.

#### Scenario: Authenticated cannot call the functions
- **WHEN** an authenticated user calls either function
- **THEN** the call is refused with insufficient privilege

#### Scenario: Player id is refused by the status function
- **WHEN** the service role calls `set_gm_content_flag_status` with the id of a player in the story
- **THEN** the function raises insufficient privilege and changes nothing

### Requirement: A re-check supersedes earlier findings and respects dismissals

Each call to `record_gm_content_check` SHALL mark every open flag on the chapter as `superseded`, skip findings whose suppression key matches a story-scoped dismissal in the same story or a chapter-scoped dismissal on the same chapter for the same prose hash, insert the rest as `open`, and upsert the check row, all in one transaction. Flag rows MUST NOT be deleted by the application.

#### Scenario: Re-check supersedes open flags
- **WHEN** a chapter with two open flags is checked again
- **THEN** the two earlier flags become `superseded` and the new findings are inserted as `open`

#### Scenario: Story-wide dismissal suppresses later findings
- **WHEN** a GM dismissed a finding for the whole story and a later chapter produces a finding with the same suppression key
- **THEN** that finding is not inserted

#### Scenario: Restore lifts the suppression
- **WHEN** a manager restores a dismissed flag whose prose hash still matches the chapter's check row
- **THEN** the flag becomes `open` and its dismissal fields are cleared

### Requirement: Flags never reach a player route

The check MUST NOT write to `chapters`, `validation_report` or `entity_history`, and neither table SHALL be added to the `supabase_realtime` publication. Search, export (including a GM's own export), share links, the creator public view and the Voice Lab snapshot MUST NOT read either table. An import-boundary test SHALL fail when a module outside the allowed list imports the store or names either table.

#### Scenario: Not in realtime
- **WHEN** the SQL test reads `pg_publication_tables` for `supabase_realtime`
- **THEN** neither table is listed

#### Scenario: Nothing written to chapters
- **WHEN** a chapter is checked and flagged
- **THEN** the chapter row, its `validation_report` and `entity_history` are unchanged by the check

#### Scenario: Export carries no flag
- **WHEN** a GM exports a story that has open flags
- **THEN** the export contains no flag field, matched term or review marker

#### Scenario: Boundary test catches a new reader
- **WHEN** a module outside the allowed list, such as the export or search module, imports the flag store
- **THEN** the import-boundary test fails

### Requirement: No sensitive text in logs

The check and its store helpers MUST NOT log prose, private source text, matched terms or `sourceRef` values. Error logs SHALL contain the chapter id and error class only.

#### Scenario: Store failure log is clean
- **WHEN** the record function call fails
- **THEN** the log line contains the chapter id and error class and no prose, terms or source reference
