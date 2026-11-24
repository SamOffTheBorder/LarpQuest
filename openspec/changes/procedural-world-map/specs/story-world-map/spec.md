## ADDED Requirements

### Requirement: Compact opt-in story storage
The system SHALL persist at most one map per story through the new `story_world_maps` pointer table and a same-story map-record entity. The entity SHALL hold the sole authoritative seed, version, strict parameters, style ID, bounded overrides, explicit bindings, revision and enabled flag; generated terrain, SVG and graph MUST be regenerated and MUST NOT be stored. Existing stories and universe pins MUST remain unchanged until explicitly configured.

#### Scenario: Enable map
- **WHEN** an owner/GM enables a map with a configured map-record type
- **THEN** the pointer and descriptor entity are created atomically with entity history, without storing mesh data or changing the story's universe pin

#### Scenario: Missing pinned schema type
- **WHEN** the pinned universe schema lacks the chosen map-record or place type
- **THEN** enable/link returns `MapSchemaNotConfigured` without mutating the universe or silently upgrading its pin

### Requirement: Membership security and database enforcement
The creating migration SHALL enable RLS on `story_world_maps`, gate SELECT through `story_members`, deny direct client writes, and restrict mutation RPCs to authenticated owner/GM members with fixed search paths. Same-story entity validation and protected entity mutation MUST be enforced at the database boundary, including generic entity RPC/extractor/service-role paths. Players/spectators MAY read as story members but MUST NOT mutate map state.

#### Scenario: Nonmember or player
- **WHEN** a nonmember attempts a map read or a player attempts a mutation through a route, direct SQL API or generic entity RPC
- **THEN** the nonmember receives no row and the mutation is denied with no pointer/entity/history changes

#### Scenario: Cross-story binding
- **WHEN** an owner/GM links an entity belonging to another story or chooses a cross-story descriptor entity
- **THEN** the entire transaction rejects even if the actor belongs to both stories

### Requirement: Atomic append-only map history
Every creation or map-state change SHALL append entity history in the same transaction. The system SHALL use expected revisions, lock the relevant map/entity and reject stale writes. Rollback, disable, retirement and reset MUST write compensating history without deleting entities or previous rows. Descriptor regeneration MUST reject while overrides or links remain active.

#### Scenario: History failure and conflicting save
- **WHEN** history insertion fails or expected revision is stale
- **THEN** no part of the descriptor, pointer or linked entity update commits

#### Scenario: Restore prior map
- **WHEN** an owner/GM restores an earlier descriptor
- **THEN** the system commits a new revision and history row preserving all previous history and descriptor provenance

### Requirement: Bidirectional place links through schema data
The system SHALL allow owner/GM promotion of sites into configured location/place entities with all required schema fields, and pinning of existing/imported same-story entities onto generated or hand-placed sites. It SHALL expose map-to-entity and entity-to-map navigation. Current-location mappings MUST name existing reference fields and types explicitly, verify same-story targets and avoid new field primitives or guessed campaign-specific keys.

#### Scenario: Promote and navigate
- **WHEN** an owner/GM promotes a site with valid required fields
- **THEN** normal entity and map histories commit together and both navigation directions resolve the same site/entity link

#### Scenario: Rename linked location
- **WHEN** an owner/GM renames a linked place
- **THEN** its entity name and map rename override change atomically with both histories, without moving terrain or other sites

#### Scenario: Duplicate or invalid link
- **WHEN** a duplicate site/entity link, invalid reference mapping or unknown site is submitted
- **THEN** the transaction rejects without partial entity creation or metadata changes

### Requirement: Canon pins preserve provenance and reject terrain mismatch
The system SHALL apply bounded named pins/rename overrides before geography queries, preserve exact canon coordinates, label them `canonical-pin` over `procedural-approximation` terrain and include valid land connectors in route lengths. It MUST reject land pins or connectors crossing water rather than relocating them, and MUST NOT claim generated terrain reconstructs canon.

#### Scenario: Imported geography
- **WHEN** an imported same-story location is explicitly pinned at valid land coordinates
- **THEN** its name/coordinate survives regeneration and zoom, its route includes the connector, and the map clearly labels the underlying terrain as approximate

#### Scenario: Canon pin in water
- **WHEN** a fixed canon land location falls in generated water
- **THEN** saving reports the mismatch without moving the pin, modifying the campaign or replacing the seed

### Requirement: Member map page with explicit failures
The system SHALL provide a member-authorized story map page and navigation, read-only for ordinary members and with owner/GM controls for configuration, site links and overrides. Unknown versions, corrupt records, revision conflicts and generation timeouts SHALL display explicit recoverable errors without silent map replacement or model fallback. Model complexity SHALL follow the proposal for security/schema work; no model execution is part of this capability.

#### Scenario: Unsupported saved generator
- **WHEN** a member opens a story whose map version is unavailable
- **THEN** the page identifies the unavailable version and retains saved metadata unchanged
