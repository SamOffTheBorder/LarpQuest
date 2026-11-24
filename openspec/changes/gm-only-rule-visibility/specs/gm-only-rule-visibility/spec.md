## ADDED Requirements

### Requirement: Private version persistence and cloning
The system SHALL route rules with optional visibility gm into universe_version_private, with private source documents and compressed canon, outside all member-readable universe-version columns. Absent visibility MUST mean members. RLS SHALL allow only universe owner or owner/GM of an exactly pinned story with inherits_private_universe = true whose current owner is also the universe owner to read private versions. Trusted service writes MUST be atomic. Clones MUST omit private rows and content. Existing versions MUST NOT be backfilled. create_story SHALL set the inheritance stamp when p_owner_id owns p_universe_id. As a narrow creation extension, the service-only pin_first_universe_for_story RPC SHALL atomically set the first pin and stamp only for a never previously pinned, currently unpinned, chapterless story owned by p_owner_id when that user owns the universe and the requested version exists. Failed eligibility MUST change nothing and raise SQLSTATE 23514 (first_universe_pin_refused). Clients MUST NOT change the stamp on insert or update or call this RPC. Other universe_id changes MUST reset the stamp to false in the same statement. Existing matching-owner stories SHALL receive a one-time stamp backfill only because GM-only content has not shipped. stories.universe_first_pinned_at SHALL default to null, be backfilled with now() for existing pinned stories, and be set by the trigger on insertion with a universe or the first null-to-non-null pin update. Clients MUST NOT supply or change this timestamp, and every role MUST be prevented from clearing or changing it once set. The protected first-pin UPDATE and trigger stamp exception MUST both require the previous timestamp to be null.

#### Scenario: Player reads version or clones
- **WHEN** a player directly selects public version columns or clones a public universe
- **THEN** only member content is returned and the clone has no private row

#### Scenario: Roles and version pin
- **WHEN** a GM in the universe owner's story pinned to version 1 reads private versions 1 and 2
- **THEN** version 1 is readable and version 2 is denied unless separately authorized; unrelated members and players are denied

#### Scenario: Legacy rules
- **WHEN** a rule omits visibility and the version has no private row
- **THEN** it parses as member-visible and behaves as before

#### Scenario: Self-created pin cannot grant private access
- **WHEN** a player creates their own story pinned to another owner's readable universe version
- **THEN** creation is allowed by the existing universe read policy, but neither the engine nor owner/GM members of that new story can read its private rules or canon

#### Scenario: Unreadable source creation
- **WHEN** a user requests a new story or finalizes a premise using a universe the existing read policy denies
- **THEN** creation fails with the typed universe-not-found error before creating a story or membership

#### Scenario: Ownership transfer revokes inheritance
- **WHEN** a universe owner's pinned story is transferred to someone who does not own that universe
- **THEN** subsequent engine and Rules reads use only public rules and canon, and the new owner's GM membership grants no private source access

#### Scenario: Unilateral transfer cannot mint inheritance
- **WHEN** an outsider creates a story on a public universe, adds the universe owner as a member, then calls transfer_story_ownership to that owner and becomes GM
- **THEN** the stamp remains false and both private-table story entitlement and protected engine/viewer reads deny private content

#### Scenario: Transfer back restores a legitimate stamp
- **WHEN** a story stamped by create_story for the source owner is transferred away and later transferred back
- **THEN** inheritance stops while ownership differs and resumes on return; chapter_private_flags remain readable by the current story owner and GMs throughout

#### Scenario: Client tampering and repinning
- **WHEN** an authenticated client attempts to set the stamp directly or an existing story changes universe_id outside the protected first-pin RPC
- **THEN** the client stamp write is refused or has no effect, and a changed source resets the stamp to false atomically; version-only upgrades preserve a legitimate stamp

#### Scenario: Imported story inherits its own private rules
- **WHEN** import creates or accepts an empty, never previously pinned story, creates a universe owned by that same user, and calls the protected first-pin RPC
- **THEN** the story pin and inheritance stamp commit together and private rules are available through the owner and engine readers before chapter import

#### Scenario: Invalid first pin stops import
- **WHEN** first pin is requested for an already or previously pinned story, a story with chapters, a mismatched story owner, a universe owned by someone else or a nonexistent version
- **THEN** the RPC raises first_universe_pin_refused with SQLSTATE 23514 without changing the story, and the importer propagates the error without a plain UPDATE fallback

#### Scenario: Clearing a pin cannot restore first-pin eligibility
- **WHEN** a story created with a universe or first-pinned through the RPC has its pin cleared by a server update and the first-pin RPC is called again
- **THEN** the immutable first-pin timestamp remains set, the RPC refuses with SQLSTATE 23514, and the target story is unchanged by the refused call

#### Scenario: First-pin timestamp protection
- **WHEN** a signed-in owner or a plain server update attempts to clear or change a set first-pin timestamp
- **THEN** the update is refused and the original timestamp is preserved; clients also cannot prefill the timestamp on insertion or on a never-pinned story

#### Scenario: Client cannot call first-pin RPC
- **WHEN** an authenticated client attempts the protected first-pin RPC directly
- **THEN** execution is denied and the story pin and inheritance stamp remain unchanged

### Requirement: Atomic private content reads
Engine and schema-edit loaders MUST retrieve entitlement and private content in a single security-definer SQL statement with fixed search_path, executable only by service_role. Engine reads MUST match the current story pin, creation stamp and current universe ownership. Schema edits MUST match the verified universe owner's ID in that same SELECT. Rules viewer reads SHALL use a single authenticated security-definer statement enforcing the story's inheritance and current owner/GM membership; they MUST NOT borrow another story's entitlement. Denied reads MUST behave as absent private rows; database errors MUST propagate. JavaScript MUST NOT perform a separate ownership comparison or service preflight.

#### Scenario: Transfer or upgrade before protected fetch
- **WHEN** a story transfer or version upgrade commits before the protected private SELECT
- **THEN** a load using revoked ownership or the old pin returns no private row, using exactly one database call

#### Scenario: Schema owner and viewer boundaries
- **WHEN** schema editing loads for a non-source-owner or Rules loads for a player, removed GM or differently entitled story
- **THEN** the protected SELECT returns no private row; the verified source owner and current GM of a stamped, matching-owner story can load the applicable content

### Requirement: Trusted evaluation and private flags
For a stamped story currently owned by its universe owner, the engine MUST evaluate public plus private rules and receive full canon regardless of the member triggering generation. Other stories MUST run on public rules and canon only. Member validation MUST always receive public canon. When private rules or canon apply, a second batch MUST evaluate private rules and canon-dependent standard checks with combined canon, and classify every resulting flag as GM-only. Empty private rows MUST behave as absent rows. A GM rule flag SHALL persist its rule ID, severity and fixed generic description in the member report, and its full detail in chapter_private_flags atomically. Private flags MUST remain readable by the current owner/GM for that story after either direction of ownership transfer, under the unchanged chapter_private_flags policy. Model-derived Gatekeeper detail from private context MUST NOT be copied to public proposal history.

#### Scenario: Private rule is violated
- **WHEN** the validator flags a GM rule
- **THEN** it retains its configured enforcement severity, the member report has no private description or scoped detail, and GMs can read the full flag

#### Scenario: Private canon without private rules
- **WHEN** an entitled story has private canon but no private rules
- **THEN** member rules receive public canon and a second batch checks combined canon with canon-dependent standard rules; every flag from that batch is private even for a standard rule ID

#### Scenario: Empty private payload
- **WHEN** the private row has neither private rules nor canon
- **THEN** validation runs the legacy single public-canon batch

#### Scenario: Private flag write fails
- **WHEN** the atomic publication cannot store private flag detail
- **THEN** neither the chapter publication nor its private flag row commits

### Requirement: Role-safe display and import
Server data builders SHALL omit private rule text and counts for players, show GM-only rules with a GM only badge to GMs, and project only generic private flags for players. Imported numbered exception rules MUST be GM-only and their source document MUST be absent from public canon compression and archives. Public archives MUST exclude private source documents and documents referencing any known private source document.

#### Scenario: Player and GM display
- **WHEN** Rules and Consistency data are built for a player and a GM
- **THEN** only the GM receives private rule/canon/flag text; the player receives generic flag descriptions only

#### Scenario: Imported exception document
- **WHEN** a campaign supplies ordinary rules and a canon-exceptions document
- **THEN** ordinary canon and rules remain public, exception rules and the entire exception source route privately, and public archives contain no private source or GM-document cross-reference payload

## Model complexity
Carry forward the proposal allocation: dispatched Builder implements; independent Codex B reviews the database boundary and runtime integration. Escalate SQL/runtime findings to Manager before promotion.
