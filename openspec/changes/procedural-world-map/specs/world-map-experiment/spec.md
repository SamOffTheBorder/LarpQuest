## ADDED Requirements

### Requirement: Standalone offline prototype before integration
Phase A SHALL produce a single self-contained new `experiments/world-map/index.html` with inline script/style, no build step, imports or network requests. It SHALL expose seed, land fraction, mountain amount, settlement count and physical world-size controls; explicit regeneration; overview/regional navigation; hover/focus labels; keyboard/touch settlement selection; and a two-settlement distance readout. It MUST stand alone without application code, database, auth or model services.

#### Scenario: File launch offline
- **WHEN** the HTML is opened directly using file:// with network disabled
- **THEN** controls generate and display the world, zoom to a clicked area and measure routes between selected settlements

#### Scenario: Phone and keyboard use
- **WHEN** the page is used at 360px width by touch or keyboard
- **THEN** controls wrap without page overflow, touch controls are at least 44px, focus reveals labels, and a labelled selection alternative enables distance queries

### Requirement: Consistent data-defined atlas SVG
The prototype SHALL render SVG from its world model with one immutable `parchment-v1` style table containing fixed palette, weights, coast hatches, mountain/forest glyphs and deterministic collision-aware labels. Future styles SHALL be additional data entries such as `ink-survey` and `night-atlas`, without genre/universe/media conditions. SVG text MUST be escaped and all resources inline.

#### Scenario: Stable atlas rendering
- **WHEN** identical models and style IDs are rendered in overview twice
- **THEN** complete SVG strings match, including label decisions and glyph placement, without a font/image download

#### Scenario: Untrusted place label
- **WHEN** a later override contains markup-like text in a place name
- **THEN** it renders as text and cannot introduce scripts, HTML or external resources into the SVG

### Requirement: Portable SVG and descriptor exports
The prototype SHALL export a standalone SVG with inline definitions/styles/descriptor metadata and canonical JSON containing exactly `{seed,version,params}`. Export MUST NOT require a network or store a generated mesh in the descriptor. Integrated override bundles SHALL be explicitly distinguished from base descriptors and omit entity UUID bindings by default.

#### Scenario: Reproduce exported descriptor
- **WHEN** a Phase A exported descriptor is supplied to the same generator version
- **THEN** the canonical model and SVG geometry reproduce the original overview

### Requirement: Bounded work and honest findings
The prototype SHALL target 2665 overview vertices/5120 triangles, at most 6000 visible regional triangles and 15000 SVG elements. It SHALL measure the design's p95 laptop and phone targets over 20 fixed seeds, record real device/browser details and failures in its own new `FINDINGS.md`, and provide a cancellable worker or equivalent chunked fallback without device-dependent geometry. It MUST preserve the previous successful result on invalid input, timeout or cancellation, and suppress stale worker responses.

#### Scenario: Superseded work
- **WHEN** a second regeneration starts before the first finishes
- **THEN** the first job is cancelled or ignored by request token, controls remain usable, and only the latest successful result replaces the view

#### Scenario: Target miss or blocked workers
- **WHEN** a performance target is missed or the browser disallows Blob workers
- **THEN** findings record the miss and environment; the chunked fallback yields at most every 16ms with identical generator output and no silent reduction of mesh resolution

### Requirement: Experiment review controls subsequent work
The implementation SHALL stop after Phase A for findings review and owner visual acceptance before B-D are authorized. The new findings file MUST state proceed/revise/stop, measured evidence and remaining limitations; unrun checks MUST be marked skipped. The proposal's complexity allocation SHALL guide implementation and an agent other than the author MUST perform review.

#### Scenario: Prototype completed
- **WHEN** Phase A files and findings are ready
- **THEN** they return to Manager/owner review without application, migration or context integration starting automatically
