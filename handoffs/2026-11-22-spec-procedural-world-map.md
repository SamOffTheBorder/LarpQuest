# Handoff: spec for the procedural world map

**From:** Manager  **To:** Reviewer lane, spec author (Codex B)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** new OpenSpec change `procedural-world-map`

## Goal
A validated OpenSpec change for an algorithmic, seeded world map: the same seed always draws the same world in the same visual style, with no image model involved, and the story engine can read distances and places from it. The change starts with a standalone HTML prototype so the owner can see it before any engine work. You write the spec only; no application code.

## Owner's words (2026-11-22)
"I would also want to think about doing something like a procedurally generated map so it'll be more consistent than AI's. I wonder if it can be done because I've been seeing with Claude now, other games have been able to be done on HTML sites. So if you can have a procedurally generated world, I think that'd be good. And it can be algorithmic based too. So we can keep a similar style."

## Read first
- `CLAUDE.md` (all eight constraints, spec workflow, Deferred deliberately)
- `STORYFORGE_BUILD_PLAN.md`: universe system, entity schema, context assembly
- `openspec/config.yaml` and one finished change as a format model: `openspec/changes/progression-view-and-gm-notes/`
- `docs/docs/architecture/schema-system.md`, `context-assembly.md`, `media-generation.md`, `universe-versioning.md`
- `apps/web/src/lib/engine/schema.ts` (field primitives, including `reference`), `entities.ts`, `context.ts`
- `experiments/voice-lab/` top-level layout and its `openspec/` folder (the precedent for a standalone experiment with its own findings file)
- `FUTURE_IDEAS.md` (how experiments feed later changes)

## Design direction from the Manager (follow it; push back in the done note if the code makes part of it wrong)
1. **Feasibility answer first.** The proposal opens with a plain answer to the owner's question: yes, this is done with deterministic procedural generation, and say in two or three sentences how (seeded random numbers, a point mesh, elevation from layered noise, then rules for coasts, rivers, biomes, settlements and roads).
2. **Deterministic and pure.** One pure TypeScript generator: `generateWorld(seed, params)` returns a serialisable world model. Same input, same output, on server and client, across versions unless a generator version number is bumped (store the generator version with the seed; an old story keeps drawing with the version it was made with). No `Math.random`, no dates, no model calls. Specify the seeded generator, the mesh (for example jittered or Poisson-disc points with a Voronoi or Delaunay graph), elevation, sea level, rivers by downhill flow, moisture and temperature for biomes, settlement placement by scored sites, roads by pathfinding over the graph, and seeded name generation from syllable tables.
3. **Stored small.** Only the seed, generator version, params and overrides (pins, renamed places, hand-placed sites) are stored. The map is regenerated on demand. Say where it is stored (for a universe version, for a story, or both) and give the migration with RLS in the creating migration.
4. **One consistent style.** Rendering is SVG drawn from the world model with a fixed style sheet (line weights, coast hatching, mountain and forest glyphs, label rules), so every map looks like it belongs to the same atlas. Style variants are data (a style table), never a branch on genre or universe (constraint 1). The prototype ships one style; name two more as future data entries.
5. **Places are entities.** Map sites link to `location` entities through the existing entity system, both ways: generated sites can become location entities, and existing or imported location entities can be pinned to sites. Say how an imported campaign with fixed canon geography is handled (pins and named sites over a generated base) without any campaign-specific code.
6. **The engine reads geography.** Context assembly can include, for the entities present in a turn, where they are, what is nearby and travel distance and rough travel time between named places, computed from the map graph. That is the consistency gain over an image model: the narrator is told the geography instead of inventing it. A validator rule may check travel claims later; list it as a follow-up, not in this change.
7. **Dependencies.** Prefer no new runtime dependency. If you recommend one (for example `d3-delaunay`), say so in an Owner decisions entry with the no-dependency alternative; adding a dependency needs the owner's approval.
8. **Prototype first.** Phase A is a standalone experiment at `experiments/world-map/`: a single self-contained HTML page (inline script and style, no build step, no network requests) with a seed box, a few sliders (land fraction, mountain amount, settlement count, world size), regenerate, a second zoom level that generates a consistent regional map for a clicked area, hover labels, a distance readout between two clicked settlements, and export of SVG and of the `{seed, version, params}` JSON. It carries its own `FINDINGS.md`. Phase B moves the generator into `apps/web/src/lib/world-map/` with tests (determinism snapshot by seed, no dependence on ambient randomness or time). Phase C is storage, the story map page and entity links. Phase D is context assembly. Phase A must stand alone.
9. **Performance and limits.** Give target sizes (number of mesh cells per zoom level) and a time budget for generation and render on a mid-range laptop and a phone; the page must stay usable at phone width.

## Deliverables
`openspec/changes/procedural-world-map/` with `.openspec.yaml`, `proposal.md`, `design.md` (algorithms named step by step with the data structures, decisions with alternatives and why), `specs/<capability>/spec.md` deltas (requirements use SHALL/MUST, every requirement has at least one scenario, scenarios use exactly four hashtags), and `tasks.md` (numbered groups by phase, each task under two hours, each naming the files it touches, tests included, a docs task). Scaffold with `npx openspec new change "procedural-world-map"` if it works offline, otherwise create the files by hand in the same layout as the model change.

The proposal must include an **Owner decisions** section listing each choice the owner still has to make, with your recommended default.

## Scope
- **Do:** read code and write the files above plus your done note.
- **Do not touch:** application code, migrations, `experiments/` (the prototype is a later Builder job), other OpenSpec changes, campaign folders, `.env*`. No commits, no database commands, no paid calls.

## Acceptance checks
- [ ] `npx openspec validate procedural-world-map` exits 0 (paste the output).
- [ ] The design names an algorithm for every generation step, detailed enough that the Phase A prototype can be built without further design.
- [ ] No requirement or task introduces a conditional on genre, universe or media type; style and naming variation are data.
- [ ] No model call anywhere in generation or rendering.
- [ ] Each file path a task names either exists or is marked as new.

## Return format
Write `handoffs/2026-11-22-done-spec-procedural-world-map.md` from `~/.agents/templates/done-note.md`: what you specified, the owner decisions with defaults, anything in the Manager's direction you changed and why, and the validate output.

## If blocked
Write the question in the done note and finish the rest on your recommended default.

## Gate
None for writing the spec. The prototype starts only after the Manager reviews it.
