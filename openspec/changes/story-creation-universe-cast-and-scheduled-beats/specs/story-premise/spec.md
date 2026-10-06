## ADDED Requirements

### Requirement: Universe is chosen from a picker, not a raw identifier
The premise intent form SHALL let the user pin a universe by choosing from a list of universes they can pin, with a default option meaning "no universe". The stored value SHALL remain a universe id or null. The form MUST NOT present a fixed list of genres or media types, and nothing downstream MAY branch on which universe was chosen.

#### Scenario: User picks a universe from the list
- **WHEN** a user opens the intent form and selects one of the universes offered
- **THEN** the premise draft stores that universe's id, and generation receives its canon exactly as before

#### Scenario: User leaves the universe unset
- **WHEN** a user submits the intent form with the universe left at the default option
- **THEN** the premise draft stores a null universe id and generation runs without canon context

#### Scenario: The picker is a data list
- **WHEN** the intent form renders the universe control
- **THEN** its options are universe records the user can pin, not genre or media-type categories

### Requirement: The GM configures models during intent capture
The story-creation form SHALL let the user configure the models the new story will use, both on the premise path and the blank-story path. The configuration SHALL consist of a base preset (at minimum a choice equivalent to the "use local models" option) plus a per-role override for every role a story's model settings expose, and additionally the `premise` role. Overrides SHALL be stored on the premise draft's intent (premise path) and applied at story creation (blank path). The effective model for a role SHALL be the per-role override where the user set one, otherwise the base preset's model for that role. Premise generation and regeneration SHALL resolve the `premise` role's model from that effective configuration rather than always using the default profile, and MUST NOT name a model string at the call site. On approval, or on blank-story creation, the created story's `model_config` SHALL be seeded from the same effective configuration. The per-role controls MUST be a data list of models (free hosted models, locally installed models, or a free-text model id) and MUST NOT present a genre, universe, or media-type taxonomy.

#### Scenario: Per-role override stored on the draft
- **WHEN** a user submits the intent form having picked a specific model for one or more roles
- **THEN** the premise draft records those overrides, keyed by role, in its stored intent alongside the base preset choice

#### Scenario: Generation uses the effective configuration
- **WHEN** a premise is generated or regenerated for a draft that overrides the `premise` role
- **THEN** the `premise` role call resolves its model from that override, still declaring the role and still writing a `usage_log` row

#### Scenario: An unset role falls back to the base preset
- **WHEN** a premise is generated for a draft that overrides only `narrator`
- **THEN** the `premise` role resolves from the base preset's model for `premise`, not from the `narrator` override

#### Scenario: Approval carries the whole configuration to the story
- **WHEN** a premise draft with a base preset and per-role overrides is approved
- **THEN** `createStory` receives both, and the story's `model_config` is the overrides merged over the base preset, not the hardcoded default

#### Scenario: Blank-story path carries the same configuration
- **WHEN** a user creates a story through "skip and start blank" after setting a base preset and per-role overrides
- **THEN** the created story's `model_config` is seeded from the same merge, with no premise model call made

#### Scenario: Default when nothing is configured
- **WHEN** a user submits the form without touching the model section
- **THEN** the draft records the default base preset and an empty override map, and behavior is identical to today

#### Scenario: The per-role controls are a data list
- **WHEN** the form renders the model section
- **THEN** each role's control offers hosted free models, locally installed models, and a free-text id — never genre or media-type categories

### Requirement: Approval kicks off a background starter arc-plan draft
On premise approval, after the story, world ledger, and cast entities exist, the system SHALL draft a candidate starter arc plan in the background seeded from the approved premise's hooks, opening situation, and kept cast. The draft SHALL be stored as an unconfirmed preview only and MUST NOT feed the narrator until an owner or GM confirms it. A failure to draft MUST NOT fail or delay story creation.

#### Scenario: Starter plan drafted after the story exists
- **WHEN** a premise with hooks is approved
- **THEN** the story is created and redirected to, and a starter arc plan derived from the hooks is drafted in the background as an unconfirmed preview

#### Scenario: Starter plan is inert until confirmed
- **WHEN** the starter arc plan has been drafted but not confirmed
- **THEN** the story's live arcs are empty and the narrator receives no direction from the draft

#### Scenario: Draft failure is harmless
- **WHEN** the background starter arc-plan draft fails
- **THEN** the story, its ledger, and its cast are intact and the GM can draft a plan manually
