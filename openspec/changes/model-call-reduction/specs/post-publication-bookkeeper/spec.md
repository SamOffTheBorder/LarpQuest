## ADDED Requirements

### Requirement: One bookkeeper call returns diffs and summary

Under `passes.post_publish = 'bookkeeper'`, the system SHALL replace the separate extractor and summarizer calls for a published chapter with one `chapter_bookkeeper` call. The call MUST resolve its model from `stories.model_config` (falling back to the summarizer's resolved model), MUST write a `usage_log` row for every attempt including billed failures, and MUST receive prose with GM notes stripped. When the key is absent or `separate`, the existing workers SHALL run as today.

#### Scenario: Bookkeeper on

- **WHEN** a chapter is published in a story with post_publish `bookkeeper`
- **THEN** one `chapter_bookkeeper` call produces both the entity diffs and the summary, with one usage row for that role

#### Scenario: Switch off

- **WHEN** `passes.post_publish` is absent
- **THEN** the extraction and memory workers make their separate calls as before

### Requirement: Sections are validated and retried separately

The bookkeeper response SHALL be parsed per section: `diffs` with the extraction diff schema, and `summary` with `chapterSummarySchema`. Each valid section MUST be applied. Each invalid section SHALL get one re-ask with its single-purpose role and schema, with the validation error appended. A section still invalid after the re-ask MUST mark only its own queue row `failed`.

#### Scenario: Invalid summary, valid diffs

- **WHEN** the diffs section is valid and the summary section fails validation
- **THEN** the diffs are applied, one summarizer re-ask is made, and the extraction row is completed regardless of the re-ask outcome

#### Scenario: Re-ask also fails

- **WHEN** the summary re-ask is also invalid
- **THEN** only the memory queue row is marked failed, with the error, and the scheduled worker can retry it

### Requirement: State changes keep entity history

Every diff applied by the bookkeeper MUST go through `apply_entity_update`, so that each state change writes an `entity_history` row exactly as the separate extractor path does.

#### Scenario: Diff applied

- **WHEN** the bookkeeper applies a diff to an entity
- **THEN** one `entity_history` row is written for that diff

### Requirement: Bookkeeping never blocks publication

The bookkeeper SHALL run after the publication commit, off the response path, and MUST NOT delay, alter or reverse publication. It MUST NOT alter submissions. It SHALL claim both queue rows for the chapter atomically through `claim_bookkeeper_job`, created by migration from `drafts/claim_bookkeeper_job.sql`, and MUST do nothing if either row is held under a live claim. On a timeout or network error it MUST release both rows to `queued` for the scheduled workers.

#### Scenario: Bookkeeper times out

- **WHEN** the bookkeeper call times out
- **THEN** the chapter stays published, both queue rows return to `queued`, and the separate workers process them later

#### Scenario: Worker already holds a row

- **WHEN** the extraction worker has a live claim on the chapter's extraction row
- **THEN** `claim_bookkeeper_job` returns no row and the bookkeeper makes no call

### Requirement: Private beat check stays isolated

The bookkeeper prompt MUST NOT include the arc plan or any pending beat. Beat evaluation SHALL remain a separate `beat_checker` call, made after the bookkeeper with its existing input and schema, and skipped when no beats are eligible.

#### Scenario: Pending beats exist

- **WHEN** a chapter is published with pending beats and the bookkeeper is on
- **THEN** the bookkeeper prompt contains no beat text and a separate `beat_checker` call evaluates the beats
