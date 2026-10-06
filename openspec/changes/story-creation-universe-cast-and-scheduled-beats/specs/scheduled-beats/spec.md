## ADDED Requirements

### Requirement: Arc entries carry ordered scheduled beats
An arc entry in `stories.turn_config.arc_plan` SHALL support an optional ordered list of beats. Each beat MUST carry a `summary` (prose), a `trigger` (free text describing the narrative condition that fires it), a `status` of `pending`, `armed`, `fired`, or `void`, a `locked` boolean, and an optional `revisionNote`. A beat's `trigger` MUST be free text — the system MUST NOT enumerate trigger types or branch engine behavior on the content of a trigger, an arc, a universe, a genre, or a media type. A malformed beats list MUST NOT break the arc plan: it parses as an arc with no beats, exactly as a malformed arc plan parses as an empty plan.

#### Scenario: Beats persist on an arc
- **WHEN** an owner or GM saves an arc plan whose entry includes two beats with summaries, triggers, and default status
- **THEN** both beats are stored on that arc entry in order, each with `status` `pending` and `locked` `false`

#### Scenario: Malformed beats do not break the plan
- **WHEN** the stored `arc_plan` jsonb contains an arc whose `beats` value fails schema validation
- **THEN** the arc plan reads back with that arc present and its beats empty, and the World tab still renders

#### Scenario: A beat trigger is never a branch key
- **WHEN** the engine assembles context or runs the beat check for any two arcs with different triggers
- **THEN** the same code path runs for both, with no conditional keyed on the trigger text, the arc, or the universe

### Requirement: Beat lifecycle is propose-then-confirm
A beat SHALL move from `pending` to `armed` only through the post-publish beat check, and from `armed` to `fired` only through an explicit owner or GM confirmation. The engine MUST NOT move any beat to `fired` on its own. An owner or GM MAY set a beat to `void` to supersede it; a `void` or `fired` beat's text SHALL be retained rather than deleted, and a `revisionNote` SHALL record each transition.

#### Scenario: Beat check arms a pending beat
- **WHEN** the beat check determines a `pending` beat's trigger condition now holds after a chapter published
- **THEN** that beat's status becomes `armed` and a `revisionNote` is appended recording the arming chapter

#### Scenario: Engine never auto-fires
- **WHEN** a beat is `armed` and subsequent chapters publish
- **THEN** the beat stays `armed` until an owner or GM confirms it, and no engine path sets it to `fired`

#### Scenario: GM confirms a beat fired
- **WHEN** an owner or GM confirms an `armed` beat
- **THEN** its status becomes `fired`, and if it ran on real play its `locked` flag may be set so later arc-plan revision preserves it verbatim

#### Scenario: GM voids a superseded beat
- **WHEN** an owner or GM voids a beat
- **THEN** its status becomes `void`, its `summary` and `trigger` text remain readable, and a `revisionNote` records the reason

#### Scenario: Player cannot change a beat
- **WHEN** a member holding role `player` or `spectator` attempts to arm, fire, or void a beat
- **THEN** the system rejects it and the arc plan is unchanged

### Requirement: Post-publish beat check
After a chapter publishes, the system SHALL run a beat check off the critical path that MUST NOT delay or reverse publication. The check SHALL call the `beat_checker` model role, parse its output through a Zod schema with one retry then a typed error, and write a `usage_log` row for every attempt including a failed one. It SHALL consider only `pending` and `armed` beats on live arcs. If the story has no such beats, the check SHALL be skipped entirely with no model call.

#### Scenario: Beat check runs after publication, not before
- **WHEN** a chapter is published for a story that has `pending` beats on a live arc
- **THEN** publication completes and returns first, and the beat check runs afterward against the just-published chapter's prose

#### Scenario: Publication is never blocked by the beat check
- **WHEN** the beat check call times out or errors
- **THEN** the chapter remains published, the failure is logged, and the check is retryable without any effect on the chapter

#### Scenario: No beats means no call
- **WHEN** a chapter publishes for a story with no `pending` or `armed` beats on any live arc
- **THEN** no `beat_checker` call is made and no `usage_log` row is written for it

#### Scenario: Beat check declares its role and records usage
- **WHEN** the beat check calls the model
- **THEN** it requests the `beat_checker` role, resolves the model from the story's `model_config`, and writes a `usage_log` row recording role, resolved model, tokens, and cost — even if the call fails after tokens were billed

#### Scenario: GM-private beats are eligible
- **WHEN** a live arc with `visibility` `gm_private` has a `pending` beat
- **THEN** the beat check considers it and may arm it exactly as it would a beat on a shared arc

### Requirement: Auto-drafted starter arc plan from an approved premise
On premise approval, after the story, world ledger, and cast entities exist, the system SHALL draft a candidate starter arc plan in the background using the `arc_planner` role, seeded from the approved premise's hooks, opening situation, and kept cast. The draft MUST be stored as an unconfirmed preview only; it MUST NOT become the story's live arc plan or feed the narrator until an owner or GM confirms it. A failure to draft MUST NOT fail story creation.

#### Scenario: Starter plan is drafted from hooks
- **WHEN** a premise with hooks is approved and the story is created
- **THEN** a candidate arc plan derived from those hooks is produced in the background and stored as an unconfirmed preview

#### Scenario: Starter plan is not live until confirmed
- **WHEN** the starter arc plan has been drafted but the GM has not confirmed it
- **THEN** `liveArcs` for that story is empty and the narrator receives no story direction from it

#### Scenario: Draft failure does not affect the story
- **WHEN** the background arc-plan draft call fails
- **THEN** the story, its ledger, and its cast are unaffected, and the GM can draft a plan manually from the World tab

### Requirement: A GM-private arc can carry an armed beat scheduled at creation
The system SHALL provide a way to ensure a `gm_private` arc tracked under a name exists and append a single `armed` beat to it, restricted to `owner` and `gm`, so that a scheduled condition defined when an actor is created (for example a character's awakening condition) enters the beat lifecycle already `armed`. The appended beat's `trigger` SHALL be the free-text condition and MUST NOT be shown on any player-facing surface.

#### Scenario: A scheduled condition becomes an armed beat on a private arc
- **WHEN** an owner or GM schedules a condition under a name that has no arc yet
- **THEN** a `gm_private` arc tracked under that name is created and a single `armed` beat with the condition as its `trigger` is added to it

#### Scenario: Appending to an existing private arc
- **WHEN** a `gm_private` arc tracked under that name already exists
- **THEN** the beat is appended to it rather than a duplicate arc being created

#### Scenario: A non-GM cannot schedule a beat
- **WHEN** a member whose role is `player` or `spectator` attempts to schedule such a beat
- **THEN** the system rejects it and the arc plan is unchanged

### Requirement: GM-private arcs and unfired beats are hidden from players
Every player-facing surface — recap, chapter or arc summaries, end-of-chapter options, and story export — SHALL exclude arcs whose `visibility` is `gm_private` and SHALL exclude any beat that is not `fired`. The narrator's context MAY include `gm_private` arcs and `armed` beats. The read path that strips GM-private arc material for members SHALL be a single named function, mirroring the GM-notes stripping already applied to chapter prose.

#### Scenario: Private arc excluded from a player recap
- **WHEN** a recap is generated for a story with one `shared` and one `gm_private` live arc
- **THEN** the recap reflects only the `shared` arc

#### Scenario: Armed beat not shown to players
- **WHEN** end-of-chapter options are produced while a beat is `armed` but not `fired`
- **THEN** the options make no reference to that beat

#### Scenario: Narrator still receives the private arc
- **WHEN** context is assembled for narration of the next chapter and a `gm_private` arc is live with an `armed` beat
- **THEN** the narrator's Story Direction section includes that arc and that beat

#### Scenario: Export omits private arcs
- **WHEN** a story is exported
- **THEN** no `gm_private` arc and no unfired beat appears in the export
