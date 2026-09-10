## MODIFIED Requirements

### Requirement: GM/owner override writes a permanent canon exception
A user holding role `owner` or `gm` SHALL be able to override a validation flag (from `chapters.validation_report`) or a Gatekeeper verdict (`reject` or `allow_with_limits`) with a single action that writes a new `canon_exceptions` row. This action MUST NOT edit or delete the original flag or `proposals` row — the override is an additional, append-only record, matching the non-destructive pattern used by `entity_history`.

The same append-only mechanism SHALL also record a **pre-emptive** bypass: when an owner/GM submits a character action marked `take_as_fact` (per the `gatekeeper` capability), the system writes a `canon_exceptions` row for it before the Gatekeeper would otherwise run — recording `story_id`, `entity_id`, the action text as the `exception_note`, and `created_by`. No `proposals` row exists for a bypassed action; this row is its only ruling record.

The same mechanism SHALL also record a **direct GM canon edit** (per the `world-authoring` capability): when an owner/GM sets or removes a world-ledger key directly, the system writes a `canon_exceptions` row with `rule_id = 'gm_canon_edit'`, `exception_note` = the GM's edit note, `created_by` = the acting GM, and null entity and capability scope. This row does not respond to any flag or verdict; it is the audit record that the GM changed canon directly.

#### Scenario: Override on a validation flag
- **WHEN** a `gm` overrides a `block` or `warn` flag on a chapter's `validation_report`
- **THEN** a `canon_exceptions` row is written and the original `validation_report` entry remains unchanged

#### Scenario: Override on a Gatekeeper verdict
- **WHEN** an `owner` overrides a `reject` verdict on a `proposals` row
- **THEN** a `canon_exceptions` row is written, and the `proposals` row's `gm_override` field is set true without altering its `verdict` or `reasoning`

#### Scenario: Pre-emptive take-as-fact bypass is recorded
- **WHEN** an owner/GM submits a character action with `take_as_fact` honored
- **THEN** a `canon_exceptions` row is written naming the story, entity, action text, and acting user, and no `proposals` row is created for that action

#### Scenario: Direct GM canon edit is recorded
- **WHEN** an owner/GM applies a direct world-ledger canon edit with a note
- **THEN** a `canon_exceptions` row with `rule_id = 'gm_canon_edit'`, the note as `exception_note`, `created_by` = the GM, and null scope is written, in the same transaction that updates the ledger

#### Scenario: Player cannot bypass
- **WHEN** a user holding role `player` or `spectator` submits a character action with `take_as_fact` set
- **THEN** no `canon_exceptions` row is written and the action is evaluated by the Gatekeeper normally

### Requirement: Override requires a stated reason
Writing a `canon_exceptions` row from the override action SHALL require a non-empty `exception_note` supplied by the acting user; the system MUST reject an override attempt with no reason given. For a pre-emptive `take_as_fact` bypass, the acting user's own action text serves as the `exception_note` and MUST be non-empty (it already cannot be empty, per the submission content constraint); no separate reason prompt is required. For a direct GM canon edit, the GM's edit note serves as the `exception_note` and MUST be non-empty — a direct canon edit with an empty note is rejected before any state changes.

#### Scenario: Override with no reason rejected
- **WHEN** an owner submits the override action with an empty `exception_note`
- **THEN** the system rejects the request and writes no `canon_exceptions` row

#### Scenario: Take-as-fact uses the action text as the note
- **WHEN** an owner/GM marks a non-empty character action as `take_as_fact`
- **THEN** the `canon_exceptions` row's `exception_note` is that action text and the write succeeds without a separate reason prompt

#### Scenario: Direct canon edit requires a note
- **WHEN** an owner/GM applies a direct world-ledger canon edit with an empty note
- **THEN** the system rejects it and writes neither the ledger change nor a `canon_exceptions` row
