## ADDED Requirements

### Requirement: Portable deterministic versioned generation
The system SHALL provide a pure `generateWorld(seed, params)` v1 generator and a registry keyed by stored generator version. Identical validated seed bytes, complete parameters and version MUST yield byte-identical canonical serialised models across supported server and browser runtimes, without ambient random numbers, dates, model calls, network, locale or storage access. Changes affecting output MUST use a new generator version; older versions MUST remain available for their stories.

#### Scenario: Cross-runtime reproduction
- **WHEN** the same descriptor for each fixed fixture seed is generated in Node and Chromium with ambient randomness and time APIs set to throw
- **THEN** canonical model bytes match each other and the committed fixture, and no poisoned API is accessed

#### Scenario: Unsupported version
- **WHEN** a descriptor requests an unregistered version
- **THEN** the system reports `UnsupportedWorldVersion` and never substitutes the latest generator

#### Scenario: Invalid parameters
- **WHEN** seed bytes, parameter keys, integer bounds or finite-number checks fail the strict descriptor contract
- **THEN** generation rejects before producing a world or replacing a previous result

### Requirement: Complete reproducible terrain and graph
V1 SHALL implement the design's FNV-1a/Mulberry32 keyed streams, integer arithmetic, 64x40 jittered triangle mesh, layered value-noise elevation, quantile sea level, marching-triangle coastlines, priority-flood drainage, accumulated rivers, numeric climate/biome table, scored separated sites, pathfinding roads and syllable-table names. Topology, serialization and tie breaking MUST be stable. Style/naming variation SHALL be data; engine code MUST NOT branch on genre, universe or media type.

#### Scenario: Complete world
- **WHEN** default generation completes
- **THEN** the model contains 2665 vertices, 5120 triangles, shared edge adjacency, coasts, drainage receivers, rivers, climate, biome identifiers, sites, road paths and deterministic names

#### Scenario: Drainage and disconnected terrain
- **WHEN** generated terrain contains a depression and separate islands
- **THEN** receiver chains have no cycles and terminate at water, and no road crosses an impassable water portion

#### Scenario: Site capacity
- **WHEN** requested separated eligible sites exceed capacity
- **THEN** generation terminates with the actual count and an `insufficient-sites` warning without resampling forever

### Requirement: Regional generation preserves world identity
The system SHALL offer overview and one regional level using the design's canonical 4x4 tiles and four-way edge subdivision of intersecting parent triangles. Regional generation MUST preserve the exact clipped overview coasts, rivers, roads and all original site IDs/coordinates/names/links. It MUST NOT create independently seeded terrain, new authoritative routes or settlements.

#### Scenario: Zoom round-trip and seams
- **WHEN** adjacent regions are generated in either order and a user returns to overview
- **THEN** common boundaries and clipped overlays match, overview model bytes remain unchanged, and all distance results are identical across views

### Requirement: Shared route distance and approximate travel
The system SHALL use the design's land-edge Dijkstra costs, roads and pin connectors to return path length in km, effort-derived travel hours/days under an explicit data profile, and an explicit no-route result. It MUST use one route implementation for prototype measurement and future engine geography; display rounding MUST NOT affect path selection.

#### Scenario: Connected places
- **WHEN** two connected settlements are selected with the default walking profile
- **THEN** the result includes physical path distance and approximate hours at 4 effort-km/hour and days at 8 hours/day, matching engine-query fixtures

#### Scenario: Disconnected places
- **WHEN** sites are on disconnected land components
- **THEN** the result is `no-land-route`, with no fabricated ferry, zero distance or straight-line travel estimate

#### Scenario: Scale only
- **WHEN** widthKm doubles with other generation parameters unchanged
- **THEN** world topology and site coordinates remain unchanged and physical distances scale by two subject to documented integer rounding

### Requirement: Generation has no model orchestration
Generation, naming, rendering and geography queries SHALL execute without any AI role, image/media gateway, paid API or usage-log call. Planning model complexity SHALL follow the proposal's strong-reasoning allocation for algorithm/security work and independent Manager review, with lighter work limited to controls/docs and escalation on semantic changes; advisory models MUST NOT be represented as executed automatically.

#### Scenario: Isolated generation
- **WHEN** generator and renderer fixtures run with all network/model adapters unavailable
- **THEN** generation, SVG rendering, regional refinement and distance queries still succeed without a model configuration
