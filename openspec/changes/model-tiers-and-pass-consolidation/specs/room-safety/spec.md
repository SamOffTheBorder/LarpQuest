## MODIFIED Requirements

### Requirement: Submission-level moderation pass
Submissions SHALL undergo the existing independent moderator call at lock with content rating and fenced submitted text only, no private rules/canon/entity context. Existing output schema, one Zod retry, parse-only degraded flag and non-parse propagation MUST remain. Member-visible reason/error text MUST NOT derive from GM-only sources or echo raw provider diagnostics.

#### Scenario: Pass or flag
- **WHEN** moderation returns pass or flag, including a recorded parse-exhaustion degraded flag
- **THEN** generation may proceed after the completion prerequisite and adjudication

#### Scenario: Block reopens
- **WHEN** moderation returns block
- **THEN** the turn reopens with its safe reason and no downstream adjudication/dice/narration effects

#### Scenario: Transport failure
- **WHEN** moderation transport/auth/timeout/budget fails
- **THEN** the error propagates, outcome stays incomplete, locked transitions to failed/moderation_pending and submissions remain intact

#### Scenario: No private reason
- **WHEN** a secret rule/canon sentinel exists in private storage
- **THEN** moderator receives none of it and no member-readable moderation reason contains it

### Requirement: Recorded moderation gates all generation
generateTurn SHALL atomically require completed pass/flag and matching frozen submission hash before generation claim or model spend, for locked and failed retries alike. The canonical hash SHALL cover the multiset of content, proposals and take_as_fact, excluding user_id, entity_id, row ids and timestamps. Attribution-only SET NULL maintenance MUST leave the turn row, recorded proof and active claim unchanged in every status. Ordinary failed-turn edits/additions MUST invalidate proof atomically under the turn row lock. Missing proof MUST NOT be interpreted as pass. Authorized CAS recovery MUST support locked-to-failed for pending moderation and locked-to-open only for a committed block.

#### Scenario: Attribution detached during moderation or generation
- **WHEN** account or entity deletion only sets submission attribution to null during moderation, generation or validation
- **THEN** the same moderated intent and unchanged proof authorize completion/publication; the live claim is preserved and no new moderation is required

#### Scenario: Attribution detached from a recorded outcome
- **WHEN** attribution alone is detached from a locked or failed turn with a recorded pass/flag
- **THEN** the existing matching proof permits the generation claim without another moderation call

#### Scenario: Matching legacy hash translation
- **WHEN** the hash definition is migrated and a stored hash matches the old-definition hash of current submissions
- **THEN** only moderation_input_hash changes to the intent-only hash; unmatched hashes and all other turn fields remain unchanged

#### Scenario: Detached author cannot bypass adjudication without an audit
- **WHEN** a take_as_fact submission has no author or its author/entity disappears before the bypass audit is recorded
- **THEN** the action is evaluated by the Gatekeeper rather than treated as an unaudited established fact

#### Scenario: Existing stuck lock
- **WHEN** a legacy locked turn has null moderation_status
- **THEN** generation is refused with zero downstream calls; authorized recovery marks failed/moderation_pending and retry completes moderation before generating

#### Scenario: Failed retry has no outcome
- **WHEN** a failed turn is retried without completion
- **THEN** it stays retryable until moderation completes; submissions are unchanged

#### Scenario: Concurrent recovery
- **WHEN** an old moderator finishes after another recovery changed the state/hash
- **THEN** its stale commit is rejected and cannot authorize narration

### Requirement: Continuation inherits verified moderation
Continuation creation SHALL atomically inherit parent recorded outcome and same-story provenance only for identical copied content. Missing or mismatched proof MUST enter moderation_pending recovery, never bypass generation guards.

#### Scenario: Unchanged continuation
- **WHEN** a published parent has completed moderation and copied submission content matches
- **THEN** the continuation reuses that outcome with no new moderator call

#### Scenario: Missing parent proof
- **WHEN** continuation creation cannot prove a matching completed parent outcome
- **THEN** it remains failed/moderation_pending without narration and parent publication is unaffected

