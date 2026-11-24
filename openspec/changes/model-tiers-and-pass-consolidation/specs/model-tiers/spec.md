## ADDED Requirements

### Requirement: Five tiers preserve role precedence and legacy models
The system SHALL define writer, judge, bookkeeper, author and artist tiers with the design D1 mapping in one roles.ts table. Each call MUST retain its role and resolve explicit per-role override before tier before versioned default. Missing defaults_version MUST use immutable legacy defaults, including after default refresh. Unknown configuration keys/versions MUST be rejected.

#### Scenario: Existing per-role config behaves exactly as before
- **WHEN** a story has an existing full or partial per-role model_config and has not changed settings or opted into merged passes
- **THEN** tier resolution and absent-role fallback remain legacy; mandatory moderation recovery/privacy fixes and renderer-only media role correction apply independently of tier opt-in

#### Scenario: Tier and override coexist
- **WHEN** judge is configured to model A and validator explicitly to model B
- **THEN** validator uses B and the other judge roles inherit A, with each call attributed to its declared role

#### Scenario: Unconfigured legacy story survives default refresh
- **WHEN** model_config is null or empty and new defaults ship
- **THEN** the story retains legacy defaults and legacy per-action/digest modes without an automatic tier migration; mandatory safety fixes still apply

#### Scenario: Invalid config is refused
- **WHEN** a config includes an unknown tier, unknown default version or incompatible artist model
- **THEN** validation fails before any model request

### Requirement: Tier controls preserve explicit customization
Story settings and creation SHALL show five tier selectors and collapsed advanced role overrides with effective inheritance. Owner/GM authorization MUST protect saves. Tier edits MUST preserve explicit overrides and hidden compatibility keys. Preset application MUST avoid unintentionally shadowing tier selections. Pipeline/profile edits MUST be refused on active locked/generating/validating turns.

#### Scenario: Tier edit leaves advanced override visible
- **WHEN** the GM changes author while researcher has an explicit override
- **THEN** researcher retains that value, UI identifies the override, and only an explicit scoped clear action clears it

#### Scenario: Creation honors the selected tier
- **WHEN** the owner chooses a writer tier above a base preset and leaves narrator advanced override empty
- **THEN** the premise flow carries the chosen writer tier to the created story without materializing a higher-priority narrator preset override

#### Scenario: Player cannot change models
- **WHEN** a player submits tier or pipeline settings
- **THEN** the action is rejected using story_members authorization

### Requirement: Experimental options and defaults require evidence
The system SHALL document typesafe/jev-router as experimental with unresolved System One identity, schema, rate-limit, policy and price questions. It MUST NOT become judge default without design D8 evaluation and owner approval. Writer/artist defaults MUST require owner bake-off selection and free catalog verification. A new immutable default profile MUST NOT alter legacy profiles. Local/free preset ids and embedder configuration MUST remain unchanged.

#### Scenario: Jev fails identity verification
- **WHEN** catalog lists the router but the intended direct System One endpoint is unconfirmed
- **THEN** Jev remains an explicit experimental option and an eligible cheap structured model remains the proposed fallback default

#### Scenario: Owner selects winners
- **WHEN** the owner approves bake-off results and catalog checks pass
- **THEN** the approved new profile can seed explicitly selected/new configurations while existing configs keep their versioned values

### Requirement: Video is parked without deleting compatibility data
Videographer SHALL be hidden from normal settings/creation and active model guidance, with a parked owner-maintenance entry. Existing code, tables, placeholder config and explicit legacy behavior MUST be preserved. Revival MUST await a separate owner decision.

#### Scenario: Existing video config round-trips
- **WHEN** a story carrying videographer saves writer settings
- **THEN** its videographer key survives and the normal UI does not advertise video as available

### Requirement: High-complexity contracts survive model handoff
The proposal's high-complexity model allocation and escalation triggers SHALL be retained through implementation planning. A replacement author MUST read completed artifacts/status and resume the next incomplete stage without regenerating completed artifacts solely due to model change.

#### Scenario: Author changes mid-task
- **WHEN** the current model reaches a limit
- **THEN** the checkpoint identifies completed artifacts, next command, unresolved owner decisions and validation state for the replacement
