## ADDED Requirements

### Requirement: Retry-stable adjudication and proposal identity
All adjudication modes SHALL snapshot input/context/config and persist protected rulings with unique (turn_id, submission_id, adjudication_revision). Retries MUST repair projections/reuse results without duplicate proposals or rejudging. Committed dice plans including empty plans MUST win. In-flight settings MUST NOT change captured mode.

#### Scenario: Failed generation retry
- **WHEN** narration fails after rulings were saved
- **THEN** retry reuses results without another Gatekeeper call or duplicate proposal

#### Scenario: Partial projection failure
- **WHEN** rulings persisted but one public proposal write failed
- **THEN** retry repairs that projection from saved output

#### Scenario: Empty dice plan
- **WHEN** a committed empty plan exists
- **THEN** retry does not judge or roll again

#### Scenario: Settings change
- **WHEN** GM switches mode after the turn snapshot
- **THEN** the existing turn retains captured mode/config

### Requirement: Private-context public rulings are fixed projections
Internal adjudication MAY read GM-only rules/canon. If any private context is supplied, all member-readable model-written reason/limits/alternative/cost/check details MUST be replaced by fixed generic reasoning or omitted; only verdict and safe server data may be public. Full internal results MUST stay in service-only protected snapshots.

#### Scenario: Private rule affects verdict
- **WHEN** a private rule changes a ruling
- **THEN** players see verdict and fixed generic reason, never model private-derived explanations; narrator receives authorized internal ruling

### Requirement: Digest and extraction never gate chapter publication
Opted-in chapters SHALL queue independent extractor and summarizer digest work without awaiting models or inline beats. Digest MUST NOT contain entity diffs or image prompts. Extractor retains existing recovery and entity_history path.

#### Scenario: Workers unavailable
- **WHEN** extractor/digest workers are down during publish
- **THEN** chapter commits and responds readable with pending jobs

#### Scenario: Extraction fails
- **WHEN** extraction exhausts validation
- **THEN** publication remains and extraction is independently retryable

### Requirement: Digest schema is summary plus eligible beats
chapterDigestSchema SHALL contain existing chapterSummarySchema and optional validated unique eligible beat keys only. No eligible public-safe beats MUST omit the field/instructions. Shared summary input MUST exclude GM-only material; private beat evaluation MUST use isolated beat_checker calls and protected results. Summary embedding stays a separate embedder call.

#### Scenario: No pending beats
- **WHEN** no eligible beats exist
- **THEN** digest schema/prompt omits beats and no beat call runs

#### Scenario: Private beat condition
- **WHEN** a beat requires secret trigger context
- **THEN** it is evaluated separately without putting private context in the public-summary call

#### Scenario: Beat plan changes
- **WHEN** a returned key no longer matches snapshotted trigger/revision
- **THEN** no different beat is armed and component records recoverable conflict

### Requirement: Digest fallback is fenced and checkpointed
Digest SHALL retry invalid output once then persist summary/beat fallback mode; summarizer and beat_checker fallbacks retain their schemas/retries and actual usage. Each paid component MUST first fence/renew claim and persist attempt intent; every completed component MUST checkpoint. Unknown submitted attempts MUST require reconciliation, not automatic duplicate spend. Stale claims MUST NOT spend or commit.

#### Scenario: Worker dies mid fallback
- **WHEN** summary fallback is checkpointed then worker dies before beats
- **THEN** replacement reuses summary and runs only unfinished safe-to-submit components

#### Scenario: Worker dies mid request
- **WHEN** fallback was submitted but its result/bill is unknown
- **THEN** reclaim retains uncertain intent and does not automatically submit another request

#### Scenario: Budget refusal
- **WHEN** digest budget is refused
- **THEN** no paid fallback starts and chapter remains published

#### Scenario: Stored valid digest
- **WHEN** worker dies after validated_result persistence
- **THEN** replacement applies unfinished components without another digest call

### Requirement: Next narration requires ready prior memory and beats
Next turn MAY open before digest finishes, but generation/retrieval SHALL require active prior revision summary and eligible beat checkpoints. Missing readiness MUST return retryable memory_pending before paid generation, never silently read a missing summary. Publication MUST remain independent.

#### Scenario: Next turn races digest
- **WHEN** players open/submit next turn before digest completes
- **THEN** generation reports memory_pending; after summary/beats checkpoints it retrieves the existing summary and updated beats without a missing-summary window

### Requirement: Revision ownership and protected recovery
Digest jobs SHALL have unique chapter/revision ownership, captured mode/config, fenced claims/results/checkpoints, owner/GM story_members reads and service-only writes; legacy and digest cannot both own a revision. Prose edit MUST invalidate/requeue derived readiness and revalidate beat provenance with compensating history where needed. Archive/rollback excludes stale revisions; restore only reuses exact revision outputs.

#### Scenario: Edited chapter
- **WHEN** prose changes while old digest is running
- **THEN** new revision queues once and old worker cannot satisfy readiness or arm beats

#### Scenario: Already armed beat
- **WHEN** edit invalidates a previously armed decision
- **THEN** authorized revalidation retains provenance and writes any required compensation without deleting history

#### Scenario: Archive then restore
- **WHEN** chapter is archived and later restored
- **THEN** archived work cannot arm/read as current and only matching restored revision can reuse checkpoints

#### Scenario: Raw snapshot access
- **WHEN** player requests protected raw job/ruling input
- **THEN** access is denied across direct SQL, SSR, export and Realtime

