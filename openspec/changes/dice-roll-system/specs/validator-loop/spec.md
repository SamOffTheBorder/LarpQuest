## ADDED Requirements

### Requirement: Roll outcome binding rule
When a turn has graded binding rolls the existing validator role call SHALL receive their objectives, limits and captured effective grades and a dice.outcome_binding rule with server-owned block severity. The rule MUST flag prose contradicting an objective's grade, granting unrelated victory from a critical, or revealing hidden dice mechanics. Free rolls MUST NOT trigger this rule. Existing maximum two regeneration retries and GM escalation MUST apply while keeping the same rolls. Broad canon exceptions MUST NOT suppress this rule; an audited roll-specific override changes its binding fact. Model complexity and local compatibility evaluation SHALL follow the proposal allocation; tests MUST NOT require a hosted model.

#### Scenario: Narrated success contradicts failure
- **WHEN** the validator detects that a failed recorded objective is narrated as achieved
- **THEN** it emits a block flag and the narrator retries with the same roll set, or the turn fails for GM escalation after retry exhaustion

#### Scenario: Partial and critical scope
- **WHEN** prose turns a partial into unqualified success or uses a critical to settle unrelated future actions
- **THEN** the rule flags the contradiction without awarding new capabilities or new dice

#### Scenario: Hidden mechanics disclosure
- **WHEN** a draft explicitly reveals a hidden receipt's numeric target, source field value, dice result or grade
- **THEN** the existing validator flags it at block severity and reader-facing diagnostics redact the protected payload

#### Scenario: Free roll and none baseline
- **WHEN** the turn has only unbound free rolls, or a none story has no explicit binding checks
- **THEN** no dice binding rule or extra validator call is introduced

#### Scenario: Exact override takes effect
- **WHEN** a failed turn is retried after an authorized audited override
- **THEN** validator checks the new effective grade for that roll, retains the immutable original, and continues enforcing every other binding receipt
