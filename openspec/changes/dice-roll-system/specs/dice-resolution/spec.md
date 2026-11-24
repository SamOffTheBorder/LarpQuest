## ADDED Requirements

### Requirement: Configured resolution dispatch
The system SHALL resolve `none`, `single_die` and `dice_pool` through one registry interface with per-model strict Zod config, field mapping, rolling and grading functions. Pinned stories MUST use their universe version's configuration; standalone stories MUST use their own configuration or default `none`. Unknown slugs, invalid config and missing/nonfinite field values MUST be typed errors. Engine callers MUST NOT branch on model slug, genre, universe or media type, or name a stat outside configured field keys. Modifiers SHALL follow design D1's bounded field snapshot rules. This contract's security and retry work MUST retain the proposal's high-complexity model allocation.

#### Scenario: Existing story retains behavior
- **WHEN** an existing story has no explicit resolution settings and no explicit dice requests
- **THEN** it resolves to `none`, makes no automatic rolls, adds no dice rule or binding context, and retains today's Gatekeeper, generation and continuation behavior

#### Scenario: Config references a schema field
- **WHEN** a check maps a resource component through a configured entity type and field key
- **THEN** the model derives the bounded integer contribution and records its full source snapshot without any hardcoded stat name

#### Scenario: Invalid or mismatched configuration
- **WHEN** a config names an unknown model, nonexistent field, wrong primitive/component, or invalid pool size
- **THEN** the server raises a typed error before drawing randomness or writing a roll

#### Scenario: Pinned config is stable
- **WHEN** a newer universe version changes its resolution settings while a story remains pinned to an older version
- **THEN** the story continues to use the older version and an existing plan retains its captured settings

### Requirement: Bounded notation and secure dice
The system SHALL parse only design D2's `NdS[+K|-K]` ASCII grammar, maximum length 32, count 1–100, sides 2–1000 and constant -1000..1000, with no leading zeros or internal whitespace. Production faces MUST use server cryptographic randomness without modulo bias. Pure roll functions MUST accept injectable sources for seeded/exhaustive tests; request data MUST NOT select the source or seed. Dice MUST NOT incur a model call or usage_log row themselves.

#### Scenario: Valid notation yields an immutable calculation
- **WHEN** `2d6+3` draws faces 2 and 5
- **THEN** the receipt records faces [2,5], die sum 7, literal +3 and total 10

#### Scenario: Unsafe expressions are rejected
- **WHEN** a request contains `d20`, `01d6`, `2D6`, `2d6+1d4`, `101d6`, `1d1001`, inner whitespace or code text
- **THEN** it fails validation before any random draw or write

#### Scenario: Deterministic test source
- **WHEN** tests inject the same valid seeded source and inputs twice
- **THEN** identical ordered faces, totals and grades result, and production endpoints accept no test-seed parameter

### Requirement: Generic outcome ladder
Configured checks SHALL grade through `critical_failure`, `failure`, `partial`, `success`, `critical_success` using design D2's exact precedence and formulas. `single_die` SHALL compare one die plus the bound field modifier against a tier target, applying natural criticals first when configured. `dice_pool` SHALL count hit faces with a separate success_count; total SHALL remain the face sum. Free notation rolls MUST have null difficulty and outcome. Grades MUST bind only the named objective within Gatekeeper limits.

#### Scenario: Single-die boundaries
- **WHEN** unmodified d20 faces 1, 9, 10, 12 and 20 are graded against target 12 with partial margin 2 and natural criticals enabled
- **THEN** grades are respectively critical_failure, failure, partial, success and critical_success

#### Scenario: Pool boundaries
- **WHEN** pools [1,1], [2,3], [5,2], [5,6] and [5,5,6,6] use hitFace 5, required hits 2 and surplus 2
- **THEN** grades are respectively critical_failure, failure, partial, success and critical_success; the final pool has total 22 and success_count 4

### Requirement: Append-only roll persistence and membership policies
The creating migration SHALL enable RLS on `dice_rolls`, `dice_roll_overrides` and `dice_roll_events` (the plan table belongs to a later phase) and implement design D3's columns, relationships, constraints and policies. Every read MUST require matching story_members membership. Events MUST reveal only safe markers. Hidden gm_only result/override payloads MUST restrict reads to owner/GM. Authenticated and anonymous callers MUST have no table writes or recording RPC execution; server RPCs MUST authorize actors from membership. The server role MUST hold SELECT only on these tables, so INSERT, UPDATE and DELETE are refused even on service write paths; all writes go through the security definer recording functions. Deleting a turn, submission, entity or account MUST still succeed, with those references nulled and the receipt kept; receipts are removed together with their story. Atomic writes MUST include the public event.

#### Scenario: Cross-story and unaffiliated access
- **WHEN** a nonmember requests a receipt or a member attempts to link a roll to another story's turn/entity/submission
- **THEN** RLS denies the read and constraints/RPC validation reject the cross-story write

#### Scenario: Mutation or cascade attempt
- **WHEN** an authenticated client or service process updates/deletes a receipt, or deletes a referenced parent
- **THEN** UPDATE and DELETE by any client or service role are refused for lack of privilege, and parent deletion succeeds while the receipts stay with their references nulled

#### Scenario: Hidden payload is protected at the data boundary
- **WHEN** a player queries a hidden gm_only roll, including direct table reads and joins
- **THEN** only its safe public event is accessible; notation, objective, fields, dice, target and grade are absent from responses, logs, exports, SSR props and Realtime

#### Scenario: Removed membership
- **WHEN** a formerly authorized viewer loses story membership
- **THEN** fresh reads of both public events and protected receipts are denied

### Requirement: Authorized manual and free requests
Owner/GM SHALL request configured objective checks or unbound notation rolls; players SHALL request unbound notation rolls, optionally targeting only their controlled entity; spectators MUST be read-only. New requests MUST be accepted only on open turns, serialized against lock, limited to 20 per actor per turn, and idempotent by actor-scoped request UUID and canonical input hash. Same-key changed-input requests MUST conflict. Free rolls MUST NOT become binding after results are known. Attached manual submission checks MUST preserve the recorded revision at lock and MUST NOT be duplicated automatically.

#### Scenario: Double click and lost response
- **WHEN** the same authorized request is retried concurrently or after a response timeout
- **THEN** exactly one durable roll/event exists and every successful response returns its original faces

#### Scenario: Role or state denied
- **WHEN** a spectator rolls, a player targets another entity, or a new request races after lock
- **THEN** the server rejects it without a receipt or random result disclosure

#### Scenario: Free roll cannot decide an action
- **WHEN** a player obtains a high free-roll total
- **THEN** it remains visible but ungraded and excluded from binding narrator/validator facts

### Requirement: Visible audited overrides and visibility settings
Owner/GM SHALL configure future hidden-roll audiences as gm_only or all_members, default gm_only. Each receipt MUST snapshot its audience. Owner/GM SHALL override a graded outcome only while open or failed by appending an override plus a member-visible event with actor, time and required public reason. Original faces, total and grade MUST remain immutable. Conflicting override heads MUST fail. Overrides MUST apply to the exact roll id, never suppress future dice validation globally.

#### Scenario: Hidden override
- **WHEN** a GM overrides a gm_only hidden check on a failed turn
- **THEN** every member sees that override and its public reason, only authorized viewers see its grade, and retry uses the new effective grade with original faces

#### Scenario: Concurrent or unauthorized override
- **WHEN** a player submits an override or a second GM submits against a stale override head
- **THEN** authorization or concurrency validation rejects it and preserves the accepted audit chain

#### Scenario: Visibility changes apply prospectively
- **WHEN** a GM changes hiddenAudience from gm_only to all_members
- **THEN** future receipts use the new audience and existing hidden receipts keep their captured audience

### Requirement: Readable and accessible reveal
The turn panel and chapter reader SHALL render the safe member roll log. Authorized viewers SHALL see notation, ordered faces, source modifiers, total, pool hits when present, difficulty, original/effective grade and override audit. Other viewers SHALL see only hidden-roll/override markers. Reveal animation MUST use stored results, respect reduced motion, offer immediate accessible result text, and MUST NOT issue a second roll on reload. Existing GM-only schema-field random fill MUST remain separate and unchanged.

#### Scenario: Reload and reduced motion
- **WHEN** a member reloads a chapter with a roll and reduced motion enabled
- **THEN** the same stored result appears immediately without a new request or animation dependency

#### Scenario: Chapter hidden roll projection
- **WHEN** a player reads a chapter containing a gm_only hidden roll
- **THEN** the reader shows a hidden-roll marker and public audit without serializing protected fields
