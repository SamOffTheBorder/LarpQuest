## MODIFIED Requirements

### Requirement: GM authors a story-trajectory arc plan

A story SHALL have an optional arc plan: an ordered list of arcs — whole-story plot arcs and individual character arcs alike — stored on the story (`turn_config.arc_plan`). Each arc entry has a name, a one-paragraph summary of where the story is building toward, a free-text list of the arc's **main characters** — the characters the arc centers on, not every character who appears — a kind of `downtime` or `plot`, an approximate whole-number count of chapters until it starts (a GM estimate), an optional boolean `active` flag, an optional `track` label (a short free-text string; the default when omitted is `"main"`), and an optional `startsAfter` naming another arc that appears earlier in the plan. Any number of arcs MAY have `active` set; `active` arcs run concurrently. `track` is a free-text grouping label only and does NOT affect which arcs are active. `startsAfter` is an advisory ordering hint and does NOT gate anything at runtime. Only a user holding role `owner` or `gm` MAY create, edit, reorder, or delete the arc plan. Every member of the story MAY read it. Editing the arc plan MUST NOT call any model, create a chapter, or alter any published chapter. A `startsAfter` value that names the arc itself, or that does not match the name of an arc listed before it, MUST be rejected on save.

#### Scenario: GM creates an arc plan

- **WHEN** an owner or GM saves an arc plan with two arc entries
- **THEN** `turn_config.arc_plan` records the ordered entries with their fields, and the World tab shows them

#### Scenario: GM runs several arcs in parallel

- **WHEN** an owner or GM saves a plan with a whole-story plot arc and two per-character arcs, all with `active` set
- **THEN** the plan stores all three as active and the World tab shows all three as running concurrently

#### Scenario: Two active arcs may share a track

- **WHEN** an owner or GM saves a plan with two `active` arcs that carry the same `track` label
- **THEN** the save succeeds and both arcs are treated as active — `track` does not force one to wait

#### Scenario: startsAfter is advisory, not a gate

- **WHEN** an arc is marked `active` and also carries a `startsAfter` naming an arc that is not active
- **THEN** the save succeeds and the arc is treated as active regardless of its `startsAfter`

#### Scenario: startsAfter naming an unknown or later arc is rejected

- **WHEN** an arc plan is saved with a `startsAfter` value that matches no earlier arc's name, or names the arc itself
- **THEN** the system rejects the save and the stored plan is unchanged

#### Scenario: Member reads the arc plan

- **WHEN** any member opens the World tab for a story that has an arc plan
- **THEN** they see the arcs in order, each showing whether it is active or planned, its name, summary, main characters, kind, and track, read-only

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

When a story has an arc plan, the assembled turn context SHALL include a story-direction section listing every arc marked `active`, in plan order. The section SHALL carry, for each active arc, its name, summary, main-character list, kind, and track, and SHALL make clear when more than one arc is active that those arcs run in parallel. When no arc is marked `active`, no story-direction section is included. This section SHALL be supplied regardless of chapter format; in the `campaign` chapter format it sits with the open-threads / direction material. It is narrator context only — it MUST NOT override a player action, a Gatekeeper ruling, or established state, and MUST NOT be treated as an instruction to force any arc to begin this turn.

#### Scenario: Direction section lists every active arc

- **WHEN** a turn is assembled for a story whose plan has three `active` arcs and two planned (inactive) arcs
- **THEN** the narrator context's story-direction section contains exactly the three active arcs, each with its name, summary, main characters, kind, and track, and states that they run in parallel

#### Scenario: Single active arc

- **WHEN** a turn is assembled for a story whose plan has exactly one `active` arc
- **THEN** the story-direction section contains that one arc and no parallel-arcs line

#### Scenario: No active arc means no section

- **WHEN** a turn is assembled for a story whose arc plan exists but has no arc marked `active`
- **THEN** the narrator context contains no story-direction section and is otherwise unchanged

#### Scenario: No direction section without a plan

- **WHEN** a turn is assembled for a story with no arc plan
- **THEN** the narrator context contains no story-direction section and is otherwise unchanged

#### Scenario: Direction does not force the arc

- **WHEN** an active arc is `plot` and this turn's player actions are all downtime
- **THEN** the narrator is not required to advance that arc this turn; the direction is context for where things are heading

## ADDED Requirements

### Requirement: AI drafts or revises an arc plan as a GM-approved proposal

The World tab SHALL let a user holding role `owner` or `gm` generate a candidate arc plan with the model, in two forms: a **draft** from an optional free-text seed (plus the story's canon, active entities, recent chapters, and any existing plan), and a **revision** from a free-text instruction applied to the existing plan. Each generation SHALL declare a model role from the role table, resolve its model from `stories.model_config`, validate the model output against the arc-plan schema (one retry with the parse error appended, then a typed error), and write a `usage_log` row per call. The generated plan SHALL be returned as a preview and MUST NOT be written to `turn_config.arc_plan` until the acting owner or GM explicitly confirms it. Confirming a previewed plan SHALL persist it through the same path and validation as a manual save. A member who is not owner or GM MUST NOT be able to invoke drafting, revision, or confirmation.

#### Scenario: GM drafts a plan from a seed

- **WHEN** an owner or GM submits "Draft with AI" with a seed like "three arcs building to a village-wide tournament"
- **THEN** the system returns a candidate arc plan matching the arc-plan schema, shown as a preview, and `turn_config.arc_plan` is unchanged until the GM confirms

#### Scenario: GM confirms a previewed plan

- **WHEN** an owner or GM confirms a previewed AI-drafted plan
- **THEN** the plan is validated and written to `turn_config.arc_plan` exactly as a manual save would, and appears on the World tab

#### Scenario: GM revises the existing plan with an instruction

- **WHEN** an owner or GM submits "Edit with AI" with "add a downtime arc after the war and push the finale back two chapters"
- **THEN** the system returns a revised candidate plan as a preview, leaving the stored plan unchanged until confirmed

#### Scenario: Model output that does not match the schema fails cleanly

- **WHEN** the model's arc-plan output cannot be validated against the schema after one retry
- **THEN** the GM is shown a typed generation error, a `usage_log` row exists for each attempt, and `turn_config.arc_plan` is unchanged

#### Scenario: Player cannot invoke AI drafting

- **WHEN** a member holding role `player` or `spectator` invokes draft, revise, or confirm
- **THEN** the system rejects it and the stored plan is unchanged

#### Scenario: Drafting never auto-persists

- **WHEN** an AI draft or revision is generated but the GM navigates away without confirming
- **THEN** no change is made to `turn_config.arc_plan`
