## ADDED Requirements

### Requirement: Members can ask a grounded world advisor

The system SHALL provide a story-scoped World page where any story member can
submit a non-empty question and receive a Zod-validated answer from the story's
configured `researcher` model. The advisor prompt MUST include the pinned
universe context when available, active entity state, world ledger, and recent
chapter context, and MUST identify uncertainty when the supplied context does
not establish an answer.

#### Scenario: Member asks about established canon

- **WHEN** a story member submits a question on the World page
- **THEN** the system calls the `researcher` role with fenced story context and
  stores the validated answer in a story-scoped advisor request row

#### Scenario: Evidence is missing

- **WHEN** the question cannot be answered from the pinned canon, ledger,
  entities, or recent chapters
- **THEN** the answer explicitly says the evidence is missing or uncertain and
  does not claim the fact as established canon

#### Scenario: Non-member requests a story's advisor

- **WHEN** a user who is not a story member submits or reads an advisor request
- **THEN** the system returns the same not-found/authorization behavior as other
  story-scoped reads and makes no model call

### Requirement: System SHALL require explicit, narrow, GM-approved advisor edits

The system SHALL show any proposed world-ledger patch and require an owner or GM
to explicitly apply it. The advisor MAY return no more than ten unique
top-level `set` or `remove` operations. Applying an edit SHALL update only
`stories.world_ledger`, preserve an audit snapshot, and SHALL NOT create a
chapter or mutate the pinned universe version.

#### Scenario: GM applies a proposed patch

- **WHEN** an owner or GM confirms an unanswered request with a valid patch
- **THEN** the system atomically updates the story ledger, records before and
  after values plus the acting user, and marks the request applied

#### Scenario: Player attempts to apply a patch

- **WHEN** a player or spectator invokes the apply action
- **THEN** the system rejects it, leaves the ledger unchanged, and records no
  applied audit state

#### Scenario: Request is applied twice

- **WHEN** an already-applied request is submitted again
- **THEN** the system rejects the operation without overwriting the ledger

#### Scenario: Patch is invalid

- **WHEN** the model returns duplicate keys, more than ten operations, an empty
  key, or an unsupported operation
- **THEN** the request is not editable and no ledger state changes

### Requirement: Advisor state is member-readable and audited

The system SHALL retain the request question, answer, grounding label, proposed
patch, status, and timestamps in a story-scoped table. Any member MAY read the
story's requests; only owner/GM may apply a patch. RLS SHALL gate all rows via
`story_members`.

#### Scenario: Member views recent advisor work

- **WHEN** a member opens the World page
- **THEN** they see recent requests and answers for that story, but no requests
  belonging to another story

#### Scenario: Apply failure is non-destructive

- **WHEN** the model call, authorization check, or atomic apply fails
- **THEN** the existing ledger and published chapters remain unchanged and the
  UI reports a retryable error

### Requirement: Local models receive role-specific identity

The gateway SHALL prepend a role-specific identity preamble for every local
`ollama/...` text call. The preamble SHALL distinguish storyteller/narrator,
bookkeeper/extractor, universe researcher/advisor, validator, summarizer,
gatekeeper, moderator, and premise roles, and SHALL instruct the model to treat
the supplied universe context as authoritative. Remote model prompts SHALL
remain unchanged.

#### Scenario: Local narrator call

- **WHEN** narration resolves to an Ollama model
- **THEN** the system prompt identifies the model as StoryForge's storyteller
  and preserves the caller's narration instructions

#### Scenario: Local extractor call

- **WHEN** extraction resolves to an Ollama model
- **THEN** the system prompt identifies the model as the story's bookkeeping
  state extractor and preserves the structured-output contract

#### Scenario: Remote call compatibility

- **WHEN** any role resolves to a non-Ollama model
- **THEN** the gateway sends the caller's original system prompt without the
  local preamble
