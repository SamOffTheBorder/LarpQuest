## ADDED Requirements

### Requirement: GM sets or removes a canon fact directly, with no model call

The World tab SHALL let a user holding role `owner` or `gm` set or remove one or more top-level `stories.world_ledger` keys directly, each `set` supplying a value, together with a short free-text note stating why. Applying the edit SHALL NOT call any model. It SHALL, in one atomic operation: apply the operations to `stories.world_ledger`; record the change as an `applied` `world_advisor_requests` row whose `before_ledger` / `after_ledger` snapshot the ledger, whose `requester_id` and `applied_by` are the acting GM, and whose `question` field holds the note; and write a `canon_exceptions` row with `rule_id = 'gm_canon_edit'`, `exception_note` = the note, `created_by` = the acting GM, and null entity/capability scope. The operations MUST follow the same shape and limits as an approved advisor patch (at most ten unique top-level `set`/`remove` operations, non-empty keys). It MUST NOT create a chapter or mutate the pinned universe version. A user who is not owner or GM MUST be rejected with no state change.

#### Scenario: GM sets a canon fact

- **WHEN** an owner or GM submits a `set` operation for a ledger key with a value and a note
- **THEN** `stories.world_ledger` gains that key/value, an `applied` `world_advisor_requests` row is written with the before/after snapshot and the note as its question, and a `canon_exceptions` row with `rule_id = 'gm_canon_edit'` and the note is written — with no model call

#### Scenario: GM removes a canon fact

- **WHEN** an owner or GM submits a `remove` operation for an existing ledger key with a note
- **THEN** the key is removed from `stories.world_ledger`, and the applied-edit and canon-exception records are written as above

#### Scenario: Player attempts a direct canon edit

- **WHEN** a member holding role `player` or `spectator` invokes the direct canon edit
- **THEN** the system rejects it, the ledger is unchanged, and no `world_advisor_requests` or `canon_exceptions` row is written

#### Scenario: Note is required

- **WHEN** a direct canon edit is submitted with an empty note
- **THEN** the system rejects it and writes no state

#### Scenario: Invalid operation set

- **WHEN** the operations include a duplicate key, more than ten operations, an empty key, or an unsupported op
- **THEN** the system rejects the whole edit and writes no state

#### Scenario: Shown in both audit views

- **WHEN** a direct canon edit has been applied
- **THEN** it appears in the World tab's request history as an applied edit with its before/after ledger, and in the Rules tab's canon-exceptions list as a `gm_canon_edit` entry with its note

### Requirement: GM authors a story-trajectory arc plan

A story SHALL have an optional arc plan: an ordered list of upcoming arcs, stored on the story (`turn_config.arc_plan`). Each arc entry has a name, a one-paragraph summary of where the story is building toward, a free-text list of the characters involved, a kind of `downtime` or `plot`, and an approximate whole-number count of chapters until it starts (a GM estimate). One arc entry MAY be marked as the current arc. Only a user holding role `owner` or `gm` MAY create, edit, reorder, or delete the arc plan. Every member of the story MAY read it. Editing the arc plan MUST NOT call any model, create a chapter, or alter any published chapter.

#### Scenario: GM creates an arc plan

- **WHEN** an owner or GM saves an arc plan with two arc entries
- **THEN** `turn_config.arc_plan` records the ordered entries with their fields, and the World tab shows them

#### Scenario: Member reads the arc plan

- **WHEN** any member opens the World tab for a story that has an arc plan
- **THEN** they see the arcs in order with each arc's name, summary, characters, kind, and approximate distance, read-only

#### Scenario: Player cannot edit the arc plan

- **WHEN** a member holding role `player` or `spectator` submits an arc plan edit
- **THEN** the system rejects it and the stored plan is unchanged

#### Scenario: Arc plan is optional

- **WHEN** a story has no arc plan
- **THEN** the World tab shows an empty state for the section and turn generation is unaffected

#### Scenario: Malformed arc entry rejected

- **WHEN** an arc plan is saved with an entry missing a name or summary, or with a negative chapter estimate
- **THEN** the system rejects the save and the stored plan is unchanged

### Requirement: The arc plan feeds the narrator's context

When a story has an arc plan, the assembled turn context SHALL include a story-direction section derived from the plan's current arc — or, if none is marked current, the first arc whose approximate distance is smallest — carrying that arc's name, summary, character list, kind, and approximate distance. This section SHALL be supplied regardless of chapter format; in the `campaign` chapter format it sits with the open-threads / direction material. It is narrator context only — it MUST NOT override a player action, a Gatekeeper ruling, or established state, and MUST NOT be treated as an instruction to force the arc to begin this turn.

#### Scenario: Direction section present when a plan exists

- **WHEN** a turn is assembled for a story with an arc plan whose current arc is "The Border Incident"
- **THEN** the narrator context contains a story-direction section naming "The Border Incident", its summary, its characters, its kind, and how many chapters away it is

#### Scenario: No direction section without a plan

- **WHEN** a turn is assembled for a story with no arc plan
- **THEN** the narrator context contains no story-direction section and is otherwise unchanged

#### Scenario: Direction does not force the arc

- **WHEN** the current arc is `plot` and "~3 chapters away", and this turn's player actions are all downtime
- **THEN** the narrator is not required to start the arc this turn; the direction is context for where things are heading
