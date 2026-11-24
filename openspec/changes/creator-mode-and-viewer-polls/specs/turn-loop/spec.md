## MODIFIED Requirements

### Requirement: Submissions persist independently of generation
Submissions SHALL be written to durable storage when submitted, before any generation is attempted. No generation outcome — success, failure, timeout, or retry exhaustion — SHALL delete or alter a submission. Creating or editing a submission for a claimed entity additionally requires the acting user to control that entity, per the entity-claiming capability. Every insertion path, including ordinary actions, poll actions, deadline placeholders and continuation copies, MUST use insert_submission_if_open under a turn-row lock. Ordinary and poll submissions SHALL retain the existing acceptance of open and failed turns; continuation copies SHALL be inserted while the successor is open inside its creation transaction before it becomes locked. Poll-origin submissions MUST carry confirmed action text as proposals.text, have a unique source_creator_poll_id and remain immutable after creation, including owner/GM and direct database-client edits.

#### Scenario: Generation fails after submission
- **WHEN** generation for a turn fails at any point
- **THEN** every submission for that turn remains intact and the turn becomes retryable without the user re-entering anything

#### Scenario: Turn is retried
- **WHEN** a failed turn is retried
- **THEN** the original submissions are reused verbatim and a new generation attempt begins

#### Scenario: Ordinary submission edited before lock
- **WHEN** the controlling user edits a non-poll submission while the turn is open
- **THEN** the submission row is updated and prior text is not required to be retained

#### Scenario: Poll-origin edit rejected
- **WHEN** an author or GM attempts to edit an accepted poll-origin submission on an open or failed turn
- **THEN** the application and DB boundary reject the mutation, preserving content, proposal and provenance

#### Scenario: Non-controller cannot submit
- **WHEN** a user who does not control the targeted entity and is not owner or GM attempts to create a submission
- **THEN** the system rejects the request

#### Scenario: Poll confirmation repeated
- **WHEN** an authorized creator repeats an accepted confirmation
- **THEN** identical payload returns the original row and a changed payload conflicts without another insertion

### Requirement: Turn lock
Locking a turn SHALL freeze its submissions. New submissions and edits MUST be rejected while the turn is locked, generating, validating or published. Manual lock MUST require owner or GM; deadline lock SHALL retain its existing system authority. Every submission insertion and lock transition MUST serialize on the same turn-row lock so no ordinary, placeholder or poll action arrives after lock. A moderation block SHALL reopen the turn with all durable submissions intact. Failed turns SHALL retain existing createSubmission acceptance; retry generation MUST serialize with insertion. Returning an already accepted poll submission on idempotent retry MUST NOT be treated as a new insertion.

#### Scenario: Lock on user command
- **WHEN** an owner or GM locks an open turn with at least one submission
- **THEN** the status becomes locked and the ordinary moderation/generation workflow applies

#### Scenario: Player cannot manually lock
- **WHEN** a player or spectator attempts to lock a turn
- **THEN** the request is rejected

#### Scenario: Submission attempted after lock
- **WHEN** a new submission or edit targets a locked, generating, validating or published turn
- **THEN** it is rejected with the current state

#### Scenario: Lock races ordinary or poll insertion
- **WHEN** an ordinary or poll action races the guarded turn lock
- **THEN** it commits before lock or is rejected after lock, never appended afterward

#### Scenario: Lock with no submissions
- **WHEN** an empty turn is locked manually or by deadline
- **THEN** lock is rejected because there is no player intent

#### Scenario: Deadline-triggered lock bypasses user role check
- **WHEN** the deadline sweep locks a turn per absent policy
- **THEN** existing system authority applies without requiring a user to initiate the lock

#### Scenario: Moderation blocks then reopens
- **WHEN** lock moderation blocks a turn containing a poll-origin submission
- **THEN** the turn reopens with that row unchanged, its poll remains closed, replay returns the same row, edits are rejected and relock moderates it again
