# Handoff: world map prototype, round 3 (natural landmass)

**From:** Manager  **To:** Builder (Codex)  **Date:** 2026-11-22
**Project:** C:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest  **Task id:** `procedural-world-map` Phase A, round 3

## Goal
The landmass looks like geography, not like the page. Round 2 fixed the glyphs, names, labels, rivers' smoothness and furniture, and the Manager confirmed that from `samples/42.png` and `samples/storyforge.png`. What remains is the one thing a viewer sees first.

## Read first
- `handoffs/2026-11-22-done-world-map-prototype.md` (your rounds 1 and 2), `experiments/world-map/FINDINGS.md`
- `experiments/world-map/samples/42.png`, `storyforge.png` and the other four PNGs
- The land mask, sea rim and taper code in `experiments/world-map/index.html`

## What the Manager saw in the round 2 renders
1. **Every continent is a rounded rectangle.** The sea-rim taper that keeps land inside the frame cuts the coast into four nearly straight sides parallel to the page edges (`42`: straight north, south and east coasts with square corners; `storyforge`: the same box with one notch). This is the main thing that still reads as computed.
2. **Rivers follow the box.** In `42` a river runs straight south along the east coast and turns at right angles near Ashebryn; in `storyforge` several rivers leave the north coast as short straight vertical strokes.
3. **Almost no coastal variety.** One island in `42`, none in `storyforge`; no bays, peninsulas, capes or inland water.
4. **Minor:** a few labels sit on top of forest glyph clusters where the glyphs were thinned only directly under the text box (`storyforge`: Junorness, Duninreach); a little more clearance would help.

## Scope
- **Do:**
  1. Replace the rectangular taper with a land mask that is shaped by the terrain itself: a seeded falloff built from a few offset blobs (count, position, radius and elongation drawn from the seed) combined with coast noise at two or more scales, so each seed gives a different outline with bays, capes and peninsulas. Keep the guarantee that no land cell touches the frame, but get it from the shape (the blobs sit inside a margin and the falloff reaches sea level before the frame), not from a straight cut. A coast segment longer than about a tenth of the map width that is straight and parallel to a page edge is a failure.
  2. Islands: seeded small landmasses offshore in most maps (zero to several), never touching the frame. Lakes are optional; if you add them, rivers may end at a lake and the lake drains to the sea.
  3. Rivers: after the landmass change, confirm no river runs along the coast or along a straight line for more than a few cells; add meander that respects the drainage direction; mouths meet the coast at a natural angle.
  4. Glyph clearance around labels: a margin around each label box, not only under it.
  5. Add a numeric check to `check-round2.mjs` (or a new `check-round3.mjs`): for every sample, the longest coast run that is within a small angle of horizontal or vertical, as a fraction of map width, with a threshold that the round 2 samples fail and the new ones pass. Also a simple outline-variety measure across the six samples (for example the ratio of coast length to the perimeter of the bounding box, and bounding-box fill fraction) so six rectangles cannot pass.
  6. Regenerate the six samples, digests and PNGs. Generator version stays `1`; say so in `FINDINGS.md`. Keep every round 2 acceptance check passing (names, frame margin, river mouths, labels, determinism, bounds).
- **Do not touch:** `apps/web/` source, `supabase/`, other OpenSpec changes, `package.json` files, campaign folders, `.env*`.
- **Work in:** the existing working tree. No commits, no database commands, no paid calls, no downloads.

## Acceptance checks
- [ ] All round 2 checks still pass (paste the round 2 checker output).
- [ ] The new straight-coast check: paste the value per sample for the old round 2 fixtures (from git-untracked copies you keep as `samples-round2/` before regenerating, or from recomputing with the old mask) and for the new ones.
- [ ] Bounding-box fill fraction per sample is reported and differs visibly across seeds.
- [ ] Determinism: each seed twice gives identical JSON and SVG.
- [ ] Timings stay within the Phase A budget (paste p95 generation and render).
- [ ] `FINDINGS.md` updated: what changed in round 3, remaining weaknesses, what was not run in a browser.

## Return format
Add a "Round 3" section to `handoffs/2026-11-22-done-world-map-prototype.md` with real output.

## If blocked
Stop and write the question in the done note.

## Gate
After this round the owner looks at the prototype. Nothing in Phases B to D starts before that.
