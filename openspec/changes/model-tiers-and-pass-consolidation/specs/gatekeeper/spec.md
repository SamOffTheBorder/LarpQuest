## MODIFIED Requirements

### Requirement: Proposal evaluation against universe rules and entity state
Eligible proposals SHALL be evaluated at the existing generation-time point after context assembly, never at lock. Configured batch mode MUST use one gatekeeper request with exact per-action id coverage; per_action mode MUST retain current calls. Suppression, authorized take-as-fact bypasses, generic adapters and audit semantics MUST remain.

#### Scenario: Four actions batch
- **WHEN** four eligible actions enter generation in batch mode
- **THEN** one gatekeeper call yields four rulings while lock moderation remains independent

#### Scenario: No eligible actions
- **WHEN** all actions are absent or bypassed
- **THEN** zero Gatekeeper calls occur and existing bypass audits remain

### Requirement: Structured verdict output
Per-action contracts SHALL retain allow/allow_with_limits/reject and bounded explanations/limits/costs, with optional dice uncertain/check_key/difficulty_tier validated against that entity catalog. Batch SHALL retry Zod once then durably fall back to uncached per-action calls. Each per-action call MUST keep gatekeeper-soft-fail: one retry then visible bounded FALLBACK allow_with_limits without dice; non-parse errors propagate.

#### Scenario: Malformed batch
- **WHEN** both batch attempts fail exact coverage or tuple validation
- **THEN** per-action fallback evaluates only unfinished actions; moderation is unchanged

#### Scenario: Per-action parse exhaustion
- **WHEN** one action fails both per-action structured attempts
- **THEN** it persists a bounded FALLBACK with uncertain objective unresolved and no check

#### Scenario: Transport is not parse failure
- **WHEN** batch transport/auth/budget fails
- **THEN** turn fails retryably without automatic per-action fallback spend

#### Scenario: Invalid check tuple
- **WHEN** uncertain is false but check fields are non-null
- **THEN** Zod rejects the tuple without rolling or granting the objective

### Requirement: Gatekeeper usage logging
Every physical Gatekeeper attempt SHALL log gatekeeper and actual model including billed invalid outputs/failures. Batched work MUST NOT log as moderator or fabricate per-action charges.

#### Scenario: Batch costs once
- **WHEN** one batch evaluates several proposals
- **THEN** one physical usage row and separate per-action audits are recorded

