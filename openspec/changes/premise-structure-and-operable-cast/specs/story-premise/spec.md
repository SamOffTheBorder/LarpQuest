## ADDED Requirements

### Requirement: The premise reasons about story structure
Premise generation SHALL ask the model to determine, from the game master's own intent, how many independently-acting threads or parties the story runs, and — when more than one — what they converge toward. This SHALL be folded into the generated `setting` and `openingSituation` prose rather than introduced as a separate reviewable section. The instruction MUST NOT name or imply any fixed vocabulary of story types, genres, or media formats; it asks a structural question that applies to any story.

#### Scenario: A single-thread pitch stays single-threaded
- **WHEN** a game master's pitch describes one group of characters acting together
- **THEN** the generated setting and opening situation describe one thread, with no invented second party

#### Scenario: A multi-party pitch gets a convergence point
- **WHEN** a game master's pitch implies multiple independently-acting groups
- **THEN** the generated opening situation names what those groups are moving toward, without requiring them to have already met

#### Scenario: No structural vocabulary is imposed
- **WHEN** the premise prompt is inspected
- **THEN** it asks about thread count and convergence in genre-neutral terms, naming no specific universe, genre, or media-type vocabulary

### Requirement: Hooks carry a checkable gate, not only a description
Each generated hook SHALL consist of a free-text description and a free-text gate: the condition that must genuinely occur on-page before the hook fires. Both fields are free text with no fixed vocabulary. The premise document schema SHALL store hooks in this shape; a stored hook lacking a gate (from before this requirement existed) SHALL be treated as having an empty gate rather than failing to parse.

#### Scenario: A generated hook has both parts
- **WHEN** a premise is generated
- **THEN** every hook in the result has a non-empty description and a gate describing what must happen for it to fire

#### Scenario: A pre-existing hook without a gate still loads
- **WHEN** a stored premise document has a hook that is a bare string with no gate
- **THEN** the document still parses, with that hook's gate treated as empty

#### Scenario: Hooks are reviewed as a structured list
- **WHEN** the game master reviews the hooks section
- **THEN** each hook's description and gate are shown and editable independently, the same way each cast member is reviewed independently

### Requirement: Cast members carry operable state, not only description
Each generated cast member SHALL include, in addition to its existing `name`/`type`/`role`/`description`: a bounded list of capabilities (each a free-text name paired with a free-text limit or cost), an optional refusal (something this character will not do), an optional tell (a behavioral or state-revealing signal), and an optional private trigger (a condition, hidden from players, under which something changes for this character). None of these fields MAY be drawn from or validated against a fixed vocabulary; every value is free text chosen to fit the story being generated.

#### Scenario: A cast member has bounded capabilities
- **WHEN** a premise is generated with a nonzero cast size
- **THEN** each cast member includes zero or more capabilities, each with a name and a stated limit, up to a fixed maximum count

#### Scenario: A refusal and a tell are optional but distinct fields
- **WHEN** a cast member's generated data is inspected
- **THEN** its refusal (if present) and its tell (if present) are stored as separate fields from its description, not folded into the description prose

#### Scenario: A private trigger is never shown to players
- **WHEN** a cast member has a generated private trigger
- **THEN** it is visible to the owner or GM reviewing the draft, and is never included in any player-facing rendering of the story

#### Scenario: No universe-specific vocabulary is hardcoded
- **WHEN** the cast generation prompt and schema are inspected
- **THEN** capabilities, refusals, tells, and triggers are typed as free text with no enum, no fixed list, and no branch on universe or genre

### Requirement: A kept cast member's private trigger becomes a scheduled beat on approval
When a premise is approved, for each kept cast member that has a private trigger, the system SHALL schedule it as an armed beat on a GM-private arc named for that character, using the existing scheduled-beat primitive. A cut cast member's private trigger SHALL NOT be scheduled. Scheduling MUST NOT block or fail story creation; a failure to schedule one cast member's trigger MUST NOT prevent the rest of approval from completing.

#### Scenario: A kept member's trigger is scheduled
- **WHEN** a premise with a kept cast member carrying a private trigger is approved
- **THEN** the created story has a GM-private arc named for that cast member with one armed beat matching the trigger

#### Scenario: A cut member's trigger is not scheduled
- **WHEN** a premise with a cast member carrying a private trigger is approved, and that member was cut before approval
- **THEN** no beat is scheduled for that member

#### Scenario: Scheduling failure does not block approval
- **WHEN** scheduling a cast member's trigger fails
- **THEN** the story, its ledger, and its other cast entities are still created successfully

### Requirement: A pinned universe's schema is checked before review, informationally
When a premise draft is pinned to a universe, the system SHALL check each generated cast member's proposed entity type against that universe version's entity schema immediately after generation, and SHALL attach the result to the draft as non-blocking, per-member warnings. This check MUST NOT prevent a section from being kept, edited, cut, or approved, and MUST NOT replace or weaken the existing schema validation performed when a kept cast member's entity is actually created on approval.

#### Scenario: An unrecognized entity type is flagged
- **WHEN** a generated cast member's type does not exist in the pinned universe's entity schema
- **THEN** the draft records a warning naming that cast member and the mismatch, visible on the review page

#### Scenario: A recognized entity type carries no warning
- **WHEN** a generated cast member's type exists in the pinned universe's entity schema
- **THEN** no warning is recorded for that cast member

#### Scenario: No pinned universe means no check
- **WHEN** a premise draft has no pinned universe
- **THEN** no schema check runs and no warnings are recorded

#### Scenario: A warning never blocks approval
- **WHEN** a cast member carries a schema warning
- **THEN** the game master can still keep, edit, cut, or approve that section exactly as if no warning existed

#### Scenario: Approval-time validation is unchanged
- **WHEN** a premise with a schema warning on a kept cast member is approved
- **THEN** entity creation still runs its own full schema validation, and a failure there is still reported per the existing partial-failure behavior
