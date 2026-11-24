# Handoff: world map prototype, round 2 (finish and polish)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `procedural-world-map` Phase A, round 2

## Goal
The prototype is finished to the first handoff's acceptance checks, and the map reads as hand-drawn rather than computed. The first round was cut off by a usage limit before its done note was written.

## Read first
- `handoffs/2026-11-22-builder-world-map-prototype.md` (the original brief; all of it still applies)
- `experiments/world-map/` as it stands: `index.html`, `load-core.mjs`, `render-samples.mjs`, `check-determinism.mjs`, `check-scheduler.mjs`, `check-browser.mjs`, `FINDINGS.md`, `measurements.json`, the `*-output.txt` files and `samples/`
- `openspec/changes/procedural-world-map/design.md` and the Phase A tasks in `tasks.md`

## What the Manager saw
The Manager rasterised `samples/42.svg` and looked at it. It works: title cartouche, compass, scale bar, coast, biomes, rivers, roads, settlements and names are all there and the page looks like an atlas. These things make it look machine-made or wrong, and are the round 2 work:
1. **Glyphs sit on a visible grid.** Mountain and forest symbols are in straight rows and columns. Place them with seeded jitter and a minimum spacing, vary size slightly, cluster mountains along ridge lines by elevation, thin forests at their edges, and never draw a glyph under a label or settlement mark.
2. **Duplicate names get a number** (`Fenorford-2`). A collision must draw a new name from the generator, never append a suffix. Many names share the same few stems (`Fen-`, `Dun-`, `Kel-`, `-ford`); widen the syllable tables and penalise reuse of a stem within one map.
3. **Rivers are straight segments with sharp angles**, and some stop short of the sea or start abruptly. Draw each river as one smoothed path from source to mouth along the drainage graph, widening downstream, ending exactly at the coast or a lake.
4. **Biome patches have blocky triangle edges.** Smooth or dither region boundaries so they follow soft curves.
5. **Land runs off the page** on the east and south edges. The land mask must keep the coast inside the frame with a sea margin on all four sides.
6. **Unlabelled settlement marks** (two at the bottom of the sample). Every settlement mark has a label or is not drawn.
7. **Furniture overlaps land.** The scale bar and compass must sit in clear sea; choose the corner by testing for land underneath, and fall back to a paper-coloured backing box.
8. **Coastline** could use the hatching or soft outer shadow the brief asked for, if it is not already there at this zoom.

## Scope
- **Do:** the eight items above, any Phase A task still unchecked, and every acceptance check from the original brief. Regenerate the six samples and the determinism fixtures after the visual changes (the generator version stays `1` because nothing has shipped; say so in `FINDINGS.md`). If a `sharp` install is reachable at `apps/web/node_modules/sharp`, add `experiments/world-map/render-png.mjs` that writes `samples/<seed>.png` at 1400 px wide for review, importing sharp by that relative path; if it cannot run in your sandbox, skip it and say so.
- **Do not touch:** `apps/web/` source, `supabase/`, other OpenSpec changes, `package.json` files, campaign folders, `.env*`.
- **Work in:** the existing working tree. No commits, no database commands, no paid calls, no downloads.

## Acceptance checks
- [ ] All acceptance checks in `handoffs/2026-11-22-builder-world-map-prototype.md`, with real output.
- [ ] No settlement name in any of the six samples contains a digit or a hyphen followed by a digit, and no two settlements on one map share a name (check from the JSON, paste the result).
- [ ] In every sample, no land cell touches the outer frame (check from the JSON, paste the result).
- [ ] Every river path in every sample ends on a coast or lake cell (check from the JSON, paste the result).
- [ ] Every settlement in the JSON has a label in the SVG, and no two label boxes overlap (compute from your own label layout data, paste the counts).
- [ ] `FINDINGS.md` updated: what changed in round 2, measured times, remaining visual weaknesses, and which interactive behaviors were not run in a browser.

## Return format
Write `handoffs/2026-11-22-done-world-map-prototype.md` from `~/.agents/templates/done-note.md`, covering both rounds.

## If blocked
Stop and write the question in the done note.

## Gate
After this round the owner looks at the prototype. Nothing in Phases B to D starts before that.
