# Done note: spec-procedural-world-map

**By:** Codex B Reviewer lane, Codex (GPT-6 family; exact serving variant not exposed)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-spec-procedural-world-map.md`

## Result

Done: authored the complete `procedural-world-map` planning change and passed OpenSpec validation; independent Manager review remains pending and no implementation was started.

## What was done

- Scaffolded offline with `npx --offline openspec new change procedural-world-map` (exit 0: `Created change 'procedural-world-map' at openspec\changes\procedural-world-map/`). Followed the CLI status/instructions contract through proposal, design, specs and tasks.
- Created `openspec/changes/procedural-world-map/.openspec.yaml`, `proposal.md`, `design.md`, `tasks.md` and four deltas: `specs/world-map-generation/spec.md`, `specs/world-map-experiment/spec.md`, `specs/story-world-map/spec.md`, `specs/context-assembly/spec.md`.
- Specified integer keyed RNG, jittered triangle graph, layered value noise, marching coasts, priority-flood drainage/flow, climate/biome tables, site scoring, route/road algorithms and seeded naming. Defined the descriptor, version retention, serialisation, errors, physical scale and travel estimates.
- Specified standalone offline HTML prototype, fixed atlas SVG style, exports, phone/keyboard interaction, cancellation/chunked fallback, two-level regional generation, sizes and explicit unmeasured performance targets. Included a later findings/owner-viewing stop before integration.
- Specified story-only compact storage with creating migration/RLS, same-story links, protected map-record entity/history transactions, explicit reference-field schema configuration and bounded plain geography input upstream of pure context assembly.
- Wrote 34 implementation tasks estimated 60-90 minutes each, all unchecked. Named new files explicitly; no app code, migrations, experiment files, campaign files, secrets, dependency manifests or other changes were edited by this run.
- Administrative writes required by shared rules: own claim/job state in `handoffs/STATUS.md`, this done note and one appended entry in `handoffs/history/done-notes-log.md`. Existing unrelated dirty application/docs/campaign files were left alone. No commits, deletes, DB commands, paid calls or live-place actions.

### Clarifications to Manager direction

1. **Pure TS versus standalone inline HTML:** A specifies a pure inline JavaScript prototype port; B extracts the same versioned algorithm to TypeScript and must prove cross-port canonical fixture equality. A does not require a transpilation/build tool.
2. **Mesh choice:** used a fixed triangulated jittered lattice, rather than Voronoi/Delaunay, to avoid a new runtime dependency and geometric robustness ambiguity. Regional zoom generates subdivisions of original triangles and clips original overlays, rather than independently re-seeding terrain. Macro geography and route answers stay fixed.
3. **Storage:** recommend story-only storage. A small new RLS pointer table locates a normal entity containing the sole descriptor payload, so every map edit has append-only entity history without storing the world twice. Pinned schemas must explicitly support the configured record/place types; no silent schema mutation or universe upgrade.
4. **Canon limits:** canon pins retain coordinates/names, but cannot make generated continents canonical. Invalid water-crossing land pins/connectors reject rather than relocate. Exact canon terrain is deferred explicitly.
5. **Context caller:** existing `buildTurnContext.entityIds` includes all active entities; geography instead uses actual submission entity IDs and configured reference fields. DB resolution stays upstream of `assembleContext`.
6. No model is used at runtime. The proposal skill's model-allocation/checkpoint sections are included, but Pro-plan entitlements/current Anthropic catalogue were not verified and no model switch or delegation was executed.

## Checks

| Check (from the handoff) | Result | Output or evidence |
|---|---|---|
| `npx openspec validate procedural-world-map` | pass | Exit 0, exact stdout: `Change 'procedural-world-map' is valid` (also passed again after final task edits). |
| Complete planning artifacts | pass | `npx --offline openspec status --change procedural-world-map --json`: `isComplete: true`; proposal/design/specs/tasks all `done`; next step: `All planning artifacts are complete; review tasks before implementation.` This is artifact completion, not task execution. |
| Algorithm for every step | specified | Design D1-D5 names algorithms, constants, graph/data structures, tie breaks, region rules and render/export behaviour. Independent design review and measured feasibility remain pending. |
| No genre/universe/media-type conditional | specified | Numeric predicates and version/style/name/config tables throughout; reference mappings are schema data. Existing engine code was not changed or endorsed. |
| No model call in generation/rendering | specified | Pure computation only; no gateway, model role, usage-log or API dependency introduced. Runtime proof belongs to A/B checks. |
| Task paths | pass | Static audit exit 0: `PASS: 45 unique task paths exist or are explicitly marked new.` |
| Requirement/scenario format | pass | `PASS: 19 requirements have SHALL/MUST and at least one scenario; 38 scenarios use exactly four hashtags.` |
| Bounded task estimates | pass | `PASS: 34 implementation tasks, estimates 60-90 minutes; all remain unchecked.` |
| Capability deltas | pass | `PASS: 4 capability deltas; metadata, proposal, design and tasks exist.` |

## Failed or skipped

- Initial auxiliary path audit failed with exit 1, `AssertionError: ['supabase/migrations/20261122000002_story_world_maps.sql']`. Root cause: the ad hoc checker recognised exactly `(new)` but not the already explicit `(new; verify free timestamp first)` marker. Corrected the checker to recognise `(new` followed by a word boundary; rerun passed for all 45 paths. This was an audit-script false positive, not a missing migration or an application bug fix.
- One preliminary `rg` search used a Windows path wildcard and returned `IO error ... (os error 123)`. Re-ran against the migration directory using `-g '*.sql'` successfully. No work remained blocked by that search.
- App tests/typecheck/build, docs build, database/RLS checks, browser/phone measurements, export inspection and prototype self-checks were **skipped** because this is spec-only and those files are not implemented. The timings in the design are targets, not measurements.
- Independent review was **not run** by this author. No approval or implementation readiness beyond validated artifact structure is claimed. Current model-plan availability research was also skipped; its unverified status is recorded rather than invented.

## Questions for the owner

All recommendations remain proposals, not approvals. The proposal's Owner decisions table lists:

- View `parchment-v1` first; future visual changes remain style data.
- Approve no new runtime dependency (recommended); Delaunay library use would require separate approval and design revision.
- Use one opt-in story map (recommended), deferring shared universe-map templates.
- Accept explicit record/place/reference schema configuration, with any universe publication/upgrade done only by an explicit owner action.
- Accept a labelled procedural base with canon pins; defer exact canonical terrain.
- Start with 1000km width and walking at 4 effort-km/hour, 8 hours/day; scale/profile remain bounded data.
- Review the standalone prototype/findings before authorizing B-D.

## Review

**Reviewer:** Pending Claude Manager or another agent different from this author.
- No independent findings recorded yet. Suggested review focus: D6 protected entity/RPC/history enforcement, D4 regional overlay invariants, D7 explicit schema opt-in, and whether the dependency-free mesh looks good enough in Phase A. No gate is cleared by this note.

## Next

Manager reviews these artifacts, records its disposition and releases the claim. After spec review, dispatch a **Phase A-only** Builder handoff for the new offline HTML and findings file. Keep B-D unstarted until the prototype is viewed and accepted. Coordinate the proposed migration timestamp with other jobs when C is eventually authorized; no migration file has been created or reserved by execution.
