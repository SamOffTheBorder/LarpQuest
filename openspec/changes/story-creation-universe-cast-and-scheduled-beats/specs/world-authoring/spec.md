## ADDED Requirements

### Requirement: Arc entries carry a visibility
Every arc entry SHALL carry a `visibility` of `shared` or `gm_private`, defaulting to `shared`. A `gm_private` arc SHALL still be eligible to be live and to feed the narrator's context, but SHALL be excluded from every member-facing arc view for anyone whose role is not `owner` or `gm`, and from every player-facing summary or recap. Only an owner or GM SHALL be able to read a `gm_private` arc's contents or set an arc's visibility.

#### Scenario: Default visibility is shared
- **WHEN** an owner or GM saves an arc entry without specifying visibility
- **THEN** the stored arc has `visibility` `shared`

#### Scenario: GM marks an arc private
- **WHEN** an owner or GM sets an arc's visibility to `gm_private` and saves
- **THEN** the arc is stored private, still participates in `liveArcs` when `active`, and disappears from the arc plan returned to non-GM members

#### Scenario: Non-GM member cannot see a private arc
- **WHEN** a member holding role `player` reads the story's arc plan
- **THEN** the response contains only `shared` arcs

#### Scenario: Non-GM member cannot set visibility
- **WHEN** a member holding role `player` attempts to change an arc's visibility
- **THEN** the system rejects it and the arc plan is unchanged

### Requirement: Arc entries carry ordered beats with triggers and lifecycle
Every arc entry SHALL support an optional ordered list of beats, each with a `summary`, a free-text `trigger`, a `status` of `pending`, `armed`, `fired`, or `void`, a `locked` boolean, and an optional `revisionNote`. Saving, editing, arming, firing, and voiding beats SHALL be restricted to `owner` and `gm`. A `locked` beat's text SHALL be preserved verbatim across any later AI revision of the arc plan. A malformed beats list on a stored arc SHALL degrade to that arc having no beats, never to a broken arc plan.

#### Scenario: Beats saved in order
- **WHEN** an owner or GM saves an arc with three beats
- **THEN** all three persist in order with default `status` `pending` and `locked` `false`

#### Scenario: Locked beat survives AI revision
- **WHEN** the arc plan is revised with AI and one of its beats is `locked`
- **THEN** the revised plan contains that beat with its `summary` and `trigger` unchanged

#### Scenario: Player cannot edit beats
- **WHEN** a member holding role `player` attempts to add or edit a beat
- **THEN** the system rejects it and writes no state

#### Scenario: Malformed beats degrade safely
- **WHEN** the stored arc plan has an arc whose `beats` fails validation
- **THEN** that arc reads back with empty beats and the World tab renders

### Requirement: Live-arc selection ignores visibility
`liveArcs` SHALL select arcs solely by their `active` flag, independent of `visibility`, so that a `gm_private` arc marked active drives the narrator. Visibility SHALL be applied as a filter at read time for member views and at assembly time for player-facing context, never as a condition in live-arc selection.

#### Scenario: Private active arc is live
- **WHEN** a `gm_private` arc has `active` true
- **THEN** `liveArcs` includes it and the narrator's Story Direction section receives it

#### Scenario: Visibility is not a live filter
- **WHEN** `liveArcs` runs over a plan mixing `shared` and `gm_private` active arcs
- **THEN** it returns all active arcs, and the shared/private distinction is applied only by the separate view and context filters

### Requirement: The arc-plan editor exposes visibility and beats
The World tab arc-plan editor SHALL let an owner or GM set each arc's visibility and edit its beats — summary, trigger, status, and locked — and SHALL present a panel listing beats armed by the most recent beat check for the GM to confirm or void. An auto-drafted starter arc plan from premise approval SHALL land in this editor as the existing unconfirmed AI-draft preview, not as a live plan.

#### Scenario: GM edits a beat in the World tab
- **WHEN** an owner or GM edits a beat's summary and trigger and saves
- **THEN** the arc plan persists the change with a `revisionNote` recorded

#### Scenario: Armed-beats panel
- **WHEN** the most recent beat check armed one or more beats
- **THEN** the World tab shows them in a panel where the GM can confirm each as `fired` or set it `void`

#### Scenario: Starter plan appears as an unconfirmed preview
- **WHEN** a GM opens the World tab shortly after approving a premise
- **THEN** the auto-drafted starter arc plan is shown as an unconfirmed preview they can confirm, edit with AI, or discard, and it is not yet live
