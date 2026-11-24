## ADDED Requirements

### Requirement: Four-state poll lifecycle
Polls SHALL have only draft, open, closed and cancelled states. A creator SHALL publish 2..5 distinct trimmed options and a title, each 1..200 characters, with a 15..1800-second duration. Content, audience mode and vote source MUST freeze at open. Poll creation MUST target the creator's controlled entity in the same story; public text MUST be explicitly creator-published, escaped and subject to story rating, without new pre-moderation calls.

#### Scenario: Invalid options
- **WHEN** a creator supplies duplicate options or six choices
- **THEN** opening is rejected without public publication

### Requirement: Atomic ballots and lazy close
Vote/close operations SHALL serialize on the poll row. Only the first eligible ballot per unique poll_id/voter_digest SHALL count; identical retry returns success and changed choice conflicts. Votes MUST require valid audience identity/mode, source, option and DB time before closes_at. Reads SHALL lazily close overdue polls without a worker. Tie/zero votes MUST require creator choice; a unique positive maximum offers a winning draft.

#### Scenario: Deadline without scheduler
- **WHEN** a vote arrives after the DB deadline before any read has closed the poll
- **THEN** it is rejected and the next read freezes the same eligible totals

#### Scenario: Concurrent close and vote
- **WHEN** requests race for the same poll lock
- **THEN** serialization and deadline checks prevent any accepted vote after close

### Requirement: Confirmed action has ordinary proposal semantics
A creator SHALL explicitly confirm/select/edit a closed result before calling createSubmission through insert_submission_if_open. The confirmed entity-action content MUST also be stored as proposals.text with take_as_fact=false, reaching ordinary Gatekeeper and lock moderation. Cancelled polls MUST NOT submit. No callback/poll result SHALL itself generate or submit an action.

#### Scenario: Poll-origin entity action reaches the Gatekeeper
- **WHEN** the creator confirms an entity-attached winning action and the turn generates
- **THEN** proposals.text equals confirmed content, buildProposalSubmissions includes it, Gatekeeper rules on it and ordinary moderation sees content

### Requirement: Immutable acceptance and moderation reopening
Poll-origin submissions SHALL be immutable after insertion through application and DB paths, including owner/GM edits. Unique source_creator_poll_id SHALL make identical authorized confirmation retries return the original and changed payloads conflict. Open and failed turn acceptance MUST match ordinary createSubmission. Locked/generating/published turns MUST reject new insertions under the shared turn lock. A moderation block MUST reopen the turn without editing, duplicating or cancelling the accepted poll action.

#### Scenario: Moderation block then reopen
- **WHEN** lock moderation blocks an accepted poll-origin action and reopens the turn
- **THEN** the poll stays closed, the original submission is unchanged, replay returns it, edits are rejected and relock moderates the same content again

#### Scenario: Unaccepted result after reopen
- **WHEN** a closed unaccepted poll is confirmed after the turn reopens from moderation block
- **THEN** one insertion is accepted under ordinary current membership/control checks

#### Scenario: Failed turn and retry
- **WHEN** a creator confirms on a failed turn before generation retry obtains the turn lock
- **THEN** ordinary and poll paths apply the same acceptance rules and retry uses all durable submissions without altering existing ones

### Requirement: Existing rate and moderation modules
Creator endpoints SHALL extend RateLimitedAction/POLICIES and the existing rate helper with explicit failClosed=false for first-slice policies, preserving existing fail-open DB-error behavior and fixed-window semantics. Exhausted budgets SHALL return 429/Retry-After. Existing lock moderation and downstream role/model_config, Zod, usage_log and untrusted fencing MUST remain in force. No new model operation SHALL be added.

#### Scenario: Rate counter DB failure
- **WHEN** a creator vote rate check has a DB error
- **THEN** the existing helper logs and fails open while audience validation, uniqueness and deadline checks still apply

#### Scenario: Moderator degraded flag
- **WHEN** ordinary lock moderation exhausts structured-output retries for a poll action
- **THEN** existing degraded flag behavior applies without a new fail-closed pre-publication policy
