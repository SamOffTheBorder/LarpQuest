## ADDED Requirements

### Requirement: Optional computed geography input
Context assembly SHALL accept optional plain computed geography resolved upstream from the enabled story map, its revision, actual submitting entity IDs and explicit current-location reference mappings. `assembleContext` MUST remain pure with no database read, model call or stored prompt. A caller omitting geography MUST produce byte-identical legacy output.

#### Scenario: Current participants
- **WHEN** a submitting entity references a same-story linked location through its configured field
- **THEN** upstream geography identifies the entity and place, coordinates/provenance, nearby reachable sites and inter-origin route distance/approximate time, using the same graph as the map

#### Scenario: Legacy caller
- **WHEN** context assembly receives no geography input
- **THEN** its output is unchanged byte for byte from the same legacy inputs

#### Scenario: No guessed location
- **WHEN** a participant has no configured field or has a null, ambiguous, stale or cross-story reference
- **THEN** its location is explicitly unknown and the engine does not infer coordinates from names or prose

### Requirement: Geography is bounded fenced context
The geography block SHALL use existing untrusted-content fences for place/entity names and pin text, at most 8 origins, 3 nearby sites within 100km per origin and 28 origin pairs, with deterministic ordering and explicit omission counts. Its 1500-token sub-budget SHALL retain complete origin/status records first and add whole nearby/route records. Required records MUST count against the existing required-context budget and raise a named budget error if they cannot fit; existing recent/retrieved priority MUST remain unchanged.

#### Scenario: Budget pressure
- **WHEN** nearby and route records cannot all fit
- **THEN** whole optional geography records are omitted in deterministic order with counts, required origins are retained, and entity/submission state is not dropped to make them fit

#### Scenario: Required geography too large
- **WHEN** required origin records exceed the geography sub-budget or total required content exceeds the story budget
- **THEN** `GeographyBudgetError` or existing `ContextBudgetError` is raised before any narrator call, with no half-record or fabricated summary

### Requirement: Unavailable geography remains explicit and nonblocking after publication
A map resolution failure SHALL produce a bounded `geography-unavailable` input and visible map-page error, with no invented route, seed change, stale revision fallback or map-triggered model call. Geography MUST NOT delay/reverse published chapters, alter submissions or introduce travel-claim validation in this change. Design and implementation model allocation SHALL follow the proposal's strong context/security reasoning and independent review.

#### Scenario: Failed regeneration
- **WHEN** upstream map resolution times out or detects corrupt/unsupported descriptor data
- **THEN** context may continue with explicit unknown geography, no distance is invented, and existing published chapters/submissions remain unchanged

#### Scenario: Separate islands
- **WHEN** two current origins lack a land route
- **THEN** the narrator receives an explicit `no-land-route` record rather than an assumed journey duration
