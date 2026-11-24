# Handoff: procedural world map, Phase A (standalone HTML prototype)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `procedural-world-map` Phase A tasks

## Goal
The owner can open one HTML file and see a procedurally generated world: type a seed, get the same map every time, in one consistent hand-drawn atlas style, with settlements, roads, names, a regional zoom and a distance readout. This is what answers the owner's question "can it be done", so how the map looks matters as much as whether it runs.

## Read first
- `openspec/changes/procedural-world-map/proposal.md`, `design.md` (every algorithm step, sizes and the `parchment-v1` style), `specs/world-map-generation/spec.md`, `specs/world-map-experiment/spec.md`, and the Phase A group in `tasks.md`
- `experiments/voice-lab/` top-level layout (precedent for a standalone experiment with a `FINDINGS.md`)
- `CLAUDE.md` constraint 1 (style and naming variation are data, never a branch on genre or universe)

## Scope
- **Do:** every Phase A task in `tasks.md`, in `experiments/world-map/` (new folder). The page is one self-contained HTML file: inline script and style, no build step, no network requests, no external fonts or libraries. Deterministic: same seed, generator version and params give byte-identical world JSON and SVG. No `Math.random`, no dates in generation.
- **Also do (Manager additions):**
  1. Keep the generator and the SVG renderer as plain functions with no DOM access (the renderer returns an SVG string), so they run under Node. Add `experiments/world-map/render-samples.mjs` that loads the same code the page uses (extract it from the HTML at run time, or keep it in one `.js` file that the page inlines through a tiny copy script; say which you chose and make sure the HTML still works when opened directly from disk) and writes `experiments/world-map/samples/<seed>.svg` and `<seed>.json` for six seeds: `1`, `42`, `storyforge`, `konoha`, `a-very-long-seed-string-0123456789`, and one seed with params at the extremes the sliders allow. Commit the outputs to the folder (they are the Manager's review material and the determinism fixtures).
  2. Add `experiments/world-map/check-determinism.mjs`: generates each sample seed twice and against the saved JSON, exits non-zero on any difference, and prints generation and render time per seed.
  3. The style must read as a finished fantasy atlas page at a glance: paper tone, inked coastline with hatching or a soft shadow, shaded or glyph mountains, forest glyphs, rivers that widen downstream, roads as dashed lines, settlement marks sized by rank, labels that do not overlap each other or the coast where avoidable, a compass rose, a scale bar and a title cartouche carrying the world name. All of it drawn from the world model with fixed style constants, so two different seeds look like pages of the same atlas.
- **Do not touch:** `apps/web/` (Phase B moves the generator there later), `supabase/`, other OpenSpec changes, `package.json` files, campaign folders, `.env*`.
- **Work in:** the existing working tree on branch `docs/interview-showcase`. No commits, no database commands, no paid calls, no downloads.

## Decisions already made (do not reopen)
- No runtime dependency; the mesh is the fixed triangulated jittered lattice from the design.
- One style, `parchment-v1`. World width 1000 km, walking 4 km per hour for 8 hours a day for the travel readout.

## Acceptance checks
- [ ] `node experiments/world-map/check-determinism.mjs` exits 0; paste its output (times per seed included).
- [ ] `node experiments/world-map/render-samples.mjs` exits 0 and the six SVG and JSON files exist; report each SVG's size in bytes and its counts of land cells, rivers, settlements and roads.
- [ ] Each sample SVG is well-formed XML (parse it in Node) and contains no `NaN`, `undefined` or `Infinity`.
- [ ] `grep -n "Math.random\|Date.now\|new Date\|fetch(\|XMLHttpRequest\|<script src\|<link " experiments/world-map/index.html` returns nothing (or only a comment you explain).
- [ ] The HTML file opens from disk with no server: state how you verified what you could without a browser, and list plainly which interactive behaviors (sliders, hover labels, zoom, two-click distance, exports, phone width) you could not run and therefore only checked by reading the code.
- [ ] `experiments/world-map/FINDINGS.md` exists: what works, measured times, known visual weaknesses, and what Phase B should change.
- [ ] Phase A tasks checked off in `tasks.md`.

## Self-check before handing back (Builder)
Paste the real result and exit code of each check in the done note. Recount any counts. Write text files as UTF-8.

## Return format
Write `handoffs/2026-11-22-done-world-map-prototype.md` from `~/.agents/templates/done-note.md`.

## If blocked
Stop and write the question in the done note. Do not guess on design decisions.

## Gate
The spec's owner-viewing stop stands: after this prototype nothing in Phases B to D starts until the owner has looked at it.
