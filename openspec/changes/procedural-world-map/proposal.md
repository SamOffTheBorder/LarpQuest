## Why

Yes: a consistent world map can be generated deterministically without an image model. Seeded random numbers place a point mesh; layered noise supplies elevation, and explicit rules derive coasts, rivers, biomes, settlements, roads and names. The same seed, parameters and generator version reproduce a serialisable world that both SVG rendering and story geography can read.

## What Changes

- Phase A: a standalone, offline `experiments/world-map/index.html` (new), with inline script/style, seed and parameter controls, regional zoom, settlement distance measurement, SVG/descriptor export and its own `FINDINGS.md` (new).
- Phase B: extract the proven algorithm into a pure, version-dispatched TypeScript generator and SVG renderer under `apps/web/src/lib/world-map/` (new), with cross-runtime fixtures.
- Phase C: explicitly enabled story maps storing only descriptors and overrides, member-readable map page, owner/GM edits, location-entity links and append-only history. No generated mesh or image is stored.
- Phase D: computed geography enters existing pure context assembly as plain data, telling the narrator where turn participants are, what is nearby, and route distance and approximate travel time.

Build-plan classification: Phase 8+ optional experiment and polish, extending the already present Phase 2 entity/version contracts and Phase 4 context boundary. A-D here are delivery stages, not replacements for build-plan phases 1-8. Phase A stands alone; B-D depend on recorded findings, Manager review, and confirmation of the existing prerequisite phases. This spec does not certify those phases' exit criteria or authorize implementation.

## Capabilities

### New Capabilities

- `world-map-generation`: deterministic versioned graph, terrain, hydrology, settlements, routes, names and stable regional views.
- `world-map-experiment`: offline prototype, atlas SVG style, interactions, export, performance targets and findings.
- `story-world-map`: compact story persistence, authorization, history, explicit entity mappings and canonical pins.

### Modified Capabilities

- `context-assembly`: additive optional computed-geography input and bounded, fenced rendering; legacy callers retain identical output.

## Impact

Future changes touch the new experiment and world-map library; `engine/turns.ts`, `engine/context.ts`, entity persistence protection, a story map route and navigation; one creating migration with RLS; SQL security tests and architecture docs. These are implementation targets only: this assignment writes planning artifacts, not application code, migrations or the experiment. No model role, model/API call, usage charge, image-generation dependency or runtime package is introduced. Style and naming variations are table data; engine code must never branch on genre, universe or media type.

## Non-goals

Exact reconstruction of an imported world's terrain, automatic canon extraction or geocoding, infinite zoom, new regional settlements, oceans/ferries as travel modes, travel-claim validation, multiplayer hidden-map/fog rules, raster artwork, media pipelines, automatic universe upgrades, or automatic import changes. A generated base with canon pins is an approximation, labelled as such; if exact terrain is required, leave the map disabled pending a later terrain-import design.

## Owner decisions

| Choice | Recommended default | Alternative / implication |
|---|---|---|
| Prototype appearance | One parchment atlas with fixed monochrome glyphs | Adjust style tokens after viewing; future `ink-survey` and `night-atlas` are data entries only |
| Runtime dependency | None: jittered lattice with fixed triangle adjacency | `d3-delaunay` for less regular geometry would need explicit owner approval and a revised determinism contract; no package addition authorized |
| Storage scope | One opt-in story map; no universe-version map column | Shared universe templates need a separate immutable-template/pinning design; existing stories never follow a latest template |
| Schema mapping | Explicit map-record type, place types, and current-location reference keys; publish a new universe schema version only on explicit owner request | Leave map disabled for a pinned schema lacking these definitions; never silently alter its pin |
| Canon geography | Hand-authored coordinates/names over a generated base; land sites in water rejected | Exact canon terrain requires a later change; do not suggest that pinning alone reconstructs it |
| Scale and travel | Width 1000 km; walking 4 km/h, 8 h/day; routes approximate | Owner can choose other bounded scale/profile values as data, never automatic geography inference |
| Progression beyond experiment | Review Phase A findings before B-D | Reject or revise prototype with no app or DB changes |

## Model complexity

High for algorithm, cross-runtime invariants, transaction security and regional consistency; moderate for prototype controls, exports and documentation. Allocation: current dispatched Codex Reviewer authors all artifacts; Claude Opus 5.5 Manager (as identified by the dispatch) reviews the spec; later Builder handles implementation and a different agent reviews it. Strong Codex reasoning is recommended for B-D; lighter work may handle isolated copy and controls but must escalate any geography, RLS or history ambiguity. Available-tool alternatives GPT-6.2 Astra/Sol are advisory only; Anthropic/Codex Pro-plan entitlements and other current Anthropic models were not verified, and no model switch, subagent, paid call or automatic Anthropic execution is authorized here. Generation/rendering runtime model complexity is zero: there are no model calls. Design, specs and tasks carry this allocation forward.
