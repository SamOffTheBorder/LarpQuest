# Done note: world map prototype, rounds 1 and 2

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-world-map-prototype-round2.md` (and its original `2026-11-22-builder-world-map-prototype.md`)

## Result

Partly done: standalone prototype and all eight round 2 visual corrections are delivered with passing Node checks and six JSON/SVG/PNG fixtures; actual browser/device acceptance, independent review and owner viewing remain open.

## What was done

- Completed and polished the existing self-contained atlas (`experiments/world-map/index.html`): deterministic integer mesh/terrain/drainage, routing, regional refinement, controls, exports and cancellable worker/fallback from round 1; sea rim/taper, complete smoothed widening rivers, fresh names with stem penalties, softened biome patches, jittered/spaced ridge/forest glyphs, complete label placement and sea-aware furniture/backings in round 2. Existing coast shadow/hatches retained.
- Expanded the determinism checker to require fresh collision names without digits and exact regional clips of the smoothed overview rivers (`experiments/world-map/check-determinism.mjs`). The Unicode seed remains actual UTF-8 `雪`.
- Added saved-artifact invariant checks reading JSON/SVG layout metadata (`experiments/world-map/check-round2.mjs`), and optional local sharp review rasterization via the requested relative app dependency path (`experiments/world-map/render-png.mjs`). No installation or download.
- Regenerated `experiments/world-map/samples/{1,42,storyforge,konoha,a-very-long-seed-string-0123456789,extremes}.{json,svg,png}` and `samples/digests.json`. PNGs are 1400 x 875. Generator version stays 1 (`world-v1`) under the Manager's explicit unshipped-prototype authorization; this is documented in findings. Original evidence is retained, including the now-stale round 1 raster.
- Updated `experiments/world-map/FINDINGS.md`, `measurements.json`, `render-output.txt`, `determinism-output.txt`, `scheduler-output.txt`, `browser-check-output.txt`; added `round2-output.txt` and `png-output.txt`.
- Updated only the Phase A checkpoint/wording in `openspec/changes/procedural-world-map/tasks.md`. Implementation tasks 1.1-1.7 and 1.9 remain checked; 1.8 and 1.10 remain unchecked for their unrun browser/device acceptance portions. No B-D task was checked or started.
- Updated the existing Builder claim in `handoffs/STATUS.md` and appended the done-note log. Claim remains for Manager review/close. No app source, Supabase, package manifests, campaign files, environment files, live targets, commits or paid calls were touched by this job. Existing concurrent edits elsewhere were left alone.

## Checks

| Check (from the handoffs) | Result | Output or evidence |
|---|---|---|
| Sample writer; six SVG/JSON pairs; sizes and feature counts | pass, exit 0 | Full real output below; all six PNGs also exist. |
| Each seed twice and saved JSON/SVG; timings | pass, exit 0 | Full real output below; `samples/digests.json`. |
| XML parse; no NaN/undefined/Infinity; bounded elements/model | pass, exit 0 | Determinism checker parses all fixture and all 16 regional SVGs; model <=8 MiB, SVG <=15000 elements. Final independent artifact recount also matched both SHA-256 digests and parsed all six XML files. |
| Numeric/duplicate settlement names | pass, exit 0 | Saved-JSON check: 142 total settlements, zero digits, zero duplicate names; 1200-name stress check also passes. |
| No land cell touches frame | pass, exit 0 | Zero frame-land cells in all six saved JSONs; margins in output below. |
| Rivers end at coast/lake | pass, exit 0 | All 165 complete river paths end exactly at cached coast intersections, with a final water vertex. No visible lakes are modeled. |
| Every site labeled; no label-box overlap | pass, exit 0 | 142/142 actual SVG labels, zero missing, zero overlapping pairs in layout data. Zero glyph overlap with labels/marks/furniture. |
| Offline source scan | pass | `rg -n 'Math\.random|Date\.now|new Date|fetch\(|XMLHttpRequest|<script src|<link ' experiments/world-map/index.html`: no output, exit 1 (expected no-match result). Same scan asserted by Node checker. |
| Pure core / region / routing / bounds / escaping | pass, exit 0 | Determinism checker: receiver DAG, water/road invariants, scale, strict inputs, 16 tiles, seams, clipped rivers, immutable zoom/route results and escaped markup. |
| Worker/fallback controller simulations | pass, exit 0 | Full real output below. Simulations do not certify browser Worker/DOM behavior. |
| Optional sharp PNGs | pass, exit 0 after import correction | Full real output below; final header recount confirms all six PNGs 1400x875. |
| OpenSpec validation | pass, exit 0 | `npx --offline openspec validate procedural-world-map`: `Change 'procedural-world-map' is valid`. |
| 20-seed timings / environment / findings | partial | Node survey completed; p95 generation 794.55 ms, SVG 61.31 ms, refinement 92.18 ms, regional SVG including refinement 221.35 ms. Shared desktop load; not a laptop/phone measurement. Browser/phone timings skipped. |
| Actual offline browser / interactive behaviors / cross-runtime equality | failed / skipped | Browser runner exits 1: installed Chrome did not expose a debugging target. Source inspection, VM execution, controller simulation and standalone rasterization succeeded; actual browser interactions were not run. |
| All Phase A checkboxes | partial | 1.8 and 1.10 deliberately remain open for unrun acceptance checks. Fully checking these off would falsely report success. |
| App npm test/typecheck/build, docs build | skipped | No app or docs implementation changed in this experiment-only handoff. Experiment-specific checks above were run; no app check result is claimed. |

### Sample writer, exit 0

```text
1: 644443 SVG bytes; land cells=1917, rivers=25, settlements=24, roads=25; generation=643.3ms render=71.2ms
42: 660408 SVG bytes; land cells=1941, rivers=31, settlements=24, roads=25; generation=620.7ms render=84.2ms
storyforge: 676546 SVG bytes; land cells=1912, rivers=28, settlements=24, roads=25; generation=365.7ms render=35.4ms
konoha: 659821 SVG bytes; land cells=1907, rivers=23, settlements=24, roads=25; generation=268.1ms render=28.4ms
a-very-long-seed-string-0123456789: 679514 SVG bytes; land cells=1918, rivers=30, settlements=24, roads=25; generation=380.9ms render=39.4ms
extremes: 973387 SVG bytes; land cells=3353, rivers=28, settlements=22, roads=23; generation=256.6ms render=30.3ms
```

Land cells count triangles having a land vertex. Rivers count full headwater-to-mouth paths; this replaces the round 1 edge/reach count. `extremes` requests land 800, mountains 500, sites 64, width 10000. It fits only 22 separated eligible sites and returns `insufficient-sites` rather than resampling forever.

### Determinism and bounded survey, exit 0

```text
PASS 1: generation=220.8ms render=26.1ms; JSON/SVG twice + saved fixture; XML valid; 4322 elements; model=1600381 bytes
PASS 42: generation=239.3ms render=22.5ms; JSON/SVG twice + saved fixture; XML valid; 4425 elements; model=1600960 bytes
PASS storyforge: generation=234.7ms render=25.1ms; JSON/SVG twice + saved fixture; XML valid; 4454 elements; model=1602594 bytes
PASS konoha: generation=214.0ms render=22.4ms; JSON/SVG twice + saved fixture; XML valid; 4386 elements; model=1597986 bytes
PASS a-very-long-seed-string-0123456789: generation=380.4ms render=29.0ms; JSON/SVG twice + saved fixture; XML valid; 4474 elements; model=1604850 bytes
PASS extremes: generation=253.9ms render=28.2ms; JSON/SVG twice + saved fixture; XML valid; 7096 elements; model=1633083 bytes
PASS validation/bounds, drainage, sites/naming, islands/routes, scaling, all 16 regions, seams, immutable zoom round-trip, escaping, chunk equivalence (longest generator step 5.08ms), offline source scan
20-seed Node p95 (no DOM): {"generationMs":794.55,"svgMs":61.31,"regionMs":92.18,"regionalSvgIncludingRefinementMs":221.35}
```

The retained loaded run is reported as measured. An earlier successful run on the same final geometry recorded Node p95 239.63 / 23.58 / 31.76 / 84.39 ms respectively. Neither establishes the specified laptop or phone targets. The final generator's longest iterator step was 5.08 ms; a separate renderer probe measured 5.59 ms overview / 6.54 ms region 5, without certifying slow-browser 16 ms bounds.

### Saved JSON / SVG layout checks, exit 0

```text
PASS 1: names=24, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=142536; river mouths on coast=25/25, invalid=0; labels=24/24, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS 42: names=24, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=145313; river mouths on coast=31/31, invalid=0; labels=24/24, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS storyforge: names=24, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=157000; river mouths on coast=28/28, invalid=0; labels=24/24, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS konoha: names=24, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=156864; river mouths on coast=23/23, invalid=0; labels=24/24, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS a-very-long-seed-string-0123456789: names=24, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=145907; river mouths on coast=30/30, invalid=0; labels=24/24, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS extremes: names=22, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=78787; river mouths on coast=28/28, invalid=0; labels=22/22, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=2/2
```

### Scheduler, exit 0

```text
PASS simulated worker termination and stale response suppression
PASS simulated cancellation retains previous world
PASS controller failure retains previous world
PASS simulated blocked worker -> real chunked generator/renderer, fixture-identical
PASS chunked fallback cancellation retains previous world
PASS simulated silent-worker timeout retains previous world
```

### PNGs, exit 0

```text
PASS 1: samples/1.png (1400 x 875)
PASS 42: samples/42.png (1400 x 875)
PASS storyforge: samples/storyforge.png (1400 x 875)
PASS konoha: samples/konoha.png (1400 x 875)
PASS a-very-long-seed-string-0123456789: samples/a-very-long-seed-string-0123456789.png (1400 x 875)
PASS extremes: samples/extremes.png (1400 x 875)
```

### Browser runner, exit 1

```text
FAIL Error: Installed Chrome did not expose a local debugging target
    at file:///C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/experiments/world-map/check-browser.mjs:20:28
```

## Failed or skipped

- Actual `file://` launch offline, slider events, hover/focus labels, pointer zoom / Overview, two-click distance, keyboard/dropdown/touch controls, browser downloads, Blob-worker behavior and 360px layout are implemented but were not run in a browser. Browser/Node cross-runtime equality, DOM timings, browser screenshots and physical laptop/phone measurements are skipped. The earlier round also encountered `spawn EPERM`; no permissions were broadened.
- The final loaded Node generation p95 exceeds the 500 ms number used by the laptop generation target; it is a desktop observation, not a passed laptop test. Performance and visual limitations are recorded in findings.
- Development failures corrected: `ERR_MODULE_NOT_FOUND ... sharp/lib/index.js` (exit 1; installed sharp exports `dist/index.mjs`); `TypeError: parsed.svg.metadata.find is not a function` (exit 1; layout metadata is nested in the clipped SVG group, now parsed explicitly); `AssertionError [ERR_ASSERTION]: disconnected generated island sites` (exit 1; former `atlas` fixture became connected after the authorized terrain changes; replaced with verified disconnected `island-check-3`); Python `UnicodeDecodeError` from a Windows-default encoding edit (corrected to explicit UTF-8, Unicode seed restored). Full root causes and earlier round failures are in `FINDINGS.md`.
- Remaining visual weaknesses: coarse/angular coasts and roads, a fairly box-like extreme-land continent, strong central/sea-rim bias, dense mountain bands at extremes, imperfect smoothed confluences/shared trunks, uneven hatch spacing and estimated rather than font-measured label boxes. New terrain leaves only 22 eligible separated sites in the extreme fixture. No independent visual approval is claimed.
- The existing root `.gitignore` ignores `/experiments/`. These artifacts exist in the working tree but need explicit inclusion during a later authorized commit. No Git-index change or commit was attempted.

## Questions for the owner

- After viewing the prototype and the six PNGs, does the owner accept the atlas direction and remaining extreme-setting weaknesses, or want another bounded visual revision?
- Manager/owner must arrange the real browser/device checks before claiming Phase A acceptance; no browser-capable evidence was available in this run.

## Review

**Reviewer:** Pending, a different agent than the author.
- No independent review has been performed in this Builder run. Implementation verification and test execution above are not review approval.

## Next

Manager dispatches independent review of the HTML/core, fixtures and findings, then obtains browser/device evidence and owner visual acceptance. The handoff's gate is intact: **nothing in B-D starts before owner viewing/acceptance and a new authorized Builder handoff**. Keep the Builder claim until Manager close. Do not promote, commit or deploy as part of this return.


## Round 3

**By:** Codex, Builder lane (GPT-6)  **Date:** 2026-11-22  **Handoff:** `handoffs/2026-11-22-builder-world-map-prototype-round3.md`

### Result

Done for the scoped round 3 implementation and available Node acceptance checks. Natural landmasses, offshore islands, safer meandering/outlet geometry and additional label clearance are delivered. Overall Phase A browser/device acceptance and the owner-viewing gate remain open. The Manager's acceptance of round 2 glyphs/names/labels/smoothing/furniture is acknowledged; no new independent review or owner visual approval is claimed.

### What changed

- Preserved all six old JSON/SVG/PNG fixtures, digests, findings and timing/check evidence under `experiments/world-map/samples-round2/` before regeneration; preserved the prior HTML as `experiments/world-map/index-round2.html`. Final artifact checks confirm every old model/SVG digest is unchanged. No deletes.
- Replaced the rectangular rim/taper in `experiments/world-map/index.html` with seeded offset/rotated ellipse supports, three coast-noise scales (4/12/48), domain warping, seeded open inlets and separated small offshore supports. Count, position, radius, elongation and orientation vary by seed. Support envelopes fit within a 64000-unit margin; bounded falloff reaches sea before the frame. Boundary water is retained as an invariant, not used to cut the visible coast.
- Preserved drainage receivers while adding small seeded downstream bends, land tests and coast-intersection rejection for safe smoothing. Local mouth approach may select an adjacent cached coast point in the terminal coastal neighborhood, and an inland control, so outlets approach at a natural angle. All final mouths are exactly cached coast points; every receiver chain still ends at water and widths grow downstream.
- Filled enclosed noisy water pockets before drainage rather than adding an undrained lake feature. The new checker proves all water connects to the ocean.
- Expanded each label's glyph exclusion area by six viewBox units on every side. No changes to accepted naming tables, glyph shapes/palette, complete label policy or furniture behavior.
- Added `experiments/world-map/check-round3.mjs`: same old/new straight-coast test, bbox fill/perimeter ratios, outline variety, offshore components, river straight/coastal runs, outlet angles, land-only river points, label clearance and connected water. Retained `check-round2.mjs` unchanged.
- Regenerated the six current JSON/SVG/PNG fixtures and digests, measurements and output logs. Updated `FINDINGS.md`, the same change's Phase A checkpoint, this note and the existing Builder claim. App source, Supabase, other changes, package manifests, campaign folders and environment files were not touched. No downloads, paid calls, database commands, commits or promotion.
- Generator version stays **1** (`world-v1`) under the explicit round 3 pre-shipment authorization. Findings records this; old round 2 evidence remains available.

### Checks and real output

| Acceptance check | Result | Evidence |
| --- | --- | --- |
| Round 2 names/frame/mouths/labels checks | pass, exit 0 | Full output below: 95 labels/sites, 127 mouths, no digits/duplicate names/frame cells/label overlaps/glyph collisions. |
| New straight-coast old/new comparison | pass, exit 0 | Every preserved round 2 fixture fails the same .10-width limit; every round 3 fixture passes. Full per-seed values below. |
| Outline variety / islands | pass, exit 0 | Bbox fill .2578-.5633 (range .3055); 1-6 substantial offshore components in every sample. |
| River direction / shore handling | pass, exit 0 | Maximum straight run 1.14 cells, shore-tangent run .63 cells, minimum mouth angle 35.4 degrees; zero pre-mouth points outside land. |
| Six-unit label clearance / connected water | pass, exit 0 | All six samples pass; full output below. No undrained inland-water feature. |
| Twice-generated JSON/SVG and saved fixtures | pass, exit 0 | Full determinism output below, including 16-region/seam/route checks, XML parsing and bounds. |
| Timings within numerical Phase A limits | pass for Node observations; device/DOM unmeasured | 20-seed Node p95 generation 329.71 ms; SVG string 14.52 ms; refinement 37.63 ms; regional SVG including refinement 77.96 ms. These are desktop Node, not measured laptop/phone/DOM acceptance. |
| Controller cancellation/fallback | pass, exit 0 | Full scheduler output below. |
| Six PNGs | pass, exit 0 | Existing sharp produces 1400 x 875 PNGs for all six seeds; final header recount confirms dimensions. |
| Final artifact hashes / old backup preservation | pass, exit 0 | All six model/SVG hashes match final digests, SVGs parse as XML, old hashes unchanged. |
| Offline resource scan | pass | `rg -n 'Math\.random|Date\.now|new Date|fetch\(|XMLHttpRequest|<script src|<link ' experiments/world-map/index.html`: no matches, exit 1 (expected). The same scan also passes in the determinism checker. |
| Findings and scope | done | Current `FINDINGS.md` records round 3 design, actual timing, old/new metrics, remaining weaknesses and all browser/device gaps. No B-D work started. |

The coast check first simplifies only sub-2500-unit jitter (2.5 viewBox units), then measures connected runs within 12 degrees of horizontal/vertical in the same direction, including wraparound. Threshold remains .10 of world width. Area is triangle-clipped land area divided by the full coast bbox, including islands; perimeter ratio is coast length divided by that bbox's perimeter. New fill must be <.88 for every sample, vary by >=.10 across six, and offshore components of >=3 vertices must occur in most samples. Offshore count excludes the largest component but can include a secondary major landmass; tiny one-/two-vertex specks are not counted.

#### Round 2 checker, exit 0

```text
PASS 1: names=13, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=126696; river mouths on coast=20/20, invalid=0; labels=13/13, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS 42: names=14, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=112669; river mouths on coast=22/22, invalid=0; labels=14/14, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS storyforge: names=15, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=96904; river mouths on coast=17/17, invalid=0; labels=15/15, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS konoha: names=14, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=125704; river mouths on coast=21/21, invalid=0; labels=14/14, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS a-very-long-seed-string-0123456789: names=18, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=127777; river mouths on coast=23/23, invalid=0; labels=18/18, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
PASS extremes: names=21, digits=0, duplicates=0; frame-land cells=0, land-vertex margin=112650; river mouths on coast=24/24, invalid=0; labels=21/21, missing=0, overlapping pairs=0; glyph collisions=0; furniture backing=0/2
```

#### Old/new coast, variety, river and clearance checker, exit 0

`FAIL (baseline)` is expected evidence that the retained old artifacts fail the same regression check. The command exits 0 only if all six baselines fail and every new sample passes.

```text
samples-round2 1: straight-axis run=0.7177 widths (limit 0.1000), bbox fill=0.8910, coast/bbox perimeter=1.0278, offshore components>=3 vertices=1; FAIL (baseline)
samples 1: straight-axis run=0.0435 widths (limit 0.1000), bbox fill=0.2795, coast/bbox perimeter=0.9450, offshore components>=3 vertices=2; PASS
  rivers: longest straight=1.14 cells; longest shore-tangent run=0.63 cells; minimum mouth angle=48.5 degrees; points outside land=0
  label glyph clearance: PASS 13 labels, six-unit margin
  water connectivity: PASS all water reaches ocean; filled pockets=1
samples-round2 42: straight-axis run=0.6928 widths (limit 0.1000), bbox fill=0.9148, coast/bbox perimeter=1.1293, offshore components>=3 vertices=1; FAIL (baseline)
samples 42: straight-axis run=0.0620 widths (limit 0.1000), bbox fill=0.3038, coast/bbox perimeter=1.3276, offshore components>=3 vertices=6; PASS
  rivers: longest straight=0.77 cells; longest shore-tangent run=0.39 cells; minimum mouth angle=35.9 degrees; points outside land=0
  label glyph clearance: PASS 14 labels, six-unit margin
  water connectivity: PASS all water reaches ocean; filled pockets=0
samples-round2 storyforge: straight-axis run=0.6968 widths (limit 0.1000), bbox fill=0.9173, coast/bbox perimeter=0.9472, offshore components>=3 vertices=0; FAIL (baseline)
samples storyforge: straight-axis run=0.0675 widths (limit 0.1000), bbox fill=0.2578, coast/bbox perimeter=1.2821, offshore components>=3 vertices=3; PASS
  rivers: longest straight=0.69 cells; longest shore-tangent run=0.25 cells; minimum mouth angle=36.8 degrees; points outside land=0
  label glyph clearance: PASS 15 labels, six-unit margin
  water connectivity: PASS all water reaches ocean; filled pockets=0
samples-round2 konoha: straight-axis run=0.6997 widths (limit 0.1000), bbox fill=0.9172, coast/bbox perimeter=0.9664, offshore components>=3 vertices=0; FAIL (baseline)
samples konoha: straight-axis run=0.0329 widths (limit 0.1000), bbox fill=0.3150, coast/bbox perimeter=1.1425, offshore components>=3 vertices=2; PASS
  rivers: longest straight=1.03 cells; longest shore-tangent run=0.45 cells; minimum mouth angle=38.8 degrees; points outside land=0
  label glyph clearance: PASS 14 labels, six-unit margin
  water connectivity: PASS all water reaches ocean; filled pockets=5
samples-round2 a-very-long-seed-string-0123456789: straight-axis run=0.6149 widths (limit 0.1000), bbox fill=0.8852, coast/bbox perimeter=1.0630, offshore components>=3 vertices=0; FAIL (baseline)
samples a-very-long-seed-string-0123456789: straight-axis run=0.0546 widths (limit 0.1000), bbox fill=0.3752, coast/bbox perimeter=1.3091, offshore components>=3 vertices=4; PASS
  rivers: longest straight=1.02 cells; longest shore-tangent run=0.24 cells; minimum mouth angle=35.4 degrees; points outside land=0
  label glyph clearance: PASS 18 labels, six-unit margin
  water connectivity: PASS all water reaches ocean; filled pockets=4
samples-round2 extremes: straight-axis run=0.8373 widths (limit 0.1000), bbox fill=0.9843, coast/bbox perimeter=0.9831, offshore components>=3 vertices=0; FAIL (baseline)
samples extremes: straight-axis run=0.0369 widths (limit 0.1000), bbox fill=0.5633, coast/bbox perimeter=1.2219, offshore components>=3 vertices=1; PASS
  rivers: longest straight=0.83 cells; longest shore-tangent run=0.38 cells; minimum mouth angle=37.3 degrees; points outside land=0
  label glyph clearance: PASS 21 labels, six-unit margin
  water connectivity: PASS all water reaches ocean; filled pockets=0
PASS outline variety: bbox fill range=0.3055 (minimum .1000); islands in 6/6 samples; all six round 2 fixtures fail the same straight-coast limit
```

#### Determinism and timings, exit 0

```text
PASS 1: generation=255.5ms render=15.6ms; JSON/SVG twice + saved fixture; XML valid; 1553 elements; model=1573844 bytes
PASS 42: generation=316.7ms render=13.4ms; JSON/SVG twice + saved fixture; XML valid; 1997 elements; model=1588618 bytes
PASS storyforge: generation=253.1ms render=10.8ms; JSON/SVG twice + saved fixture; XML valid; 1867 elements; model=1577559 bytes
PASS konoha: generation=233.1ms render=12.7ms; JSON/SVG twice + saved fixture; XML valid; 1726 elements; model=1571989 bytes
PASS a-very-long-seed-string-0123456789: generation=331.1ms render=16.2ms; JSON/SVG twice + saved fixture; XML valid; 2238 elements; model=1599055 bytes
PASS extremes: generation=314.6ms render=17.7ms; JSON/SVG twice + saved fixture; XML valid; 3105 elements; model=1618967 bytes
PASS validation/bounds, drainage, sites/naming, islands/routes, scaling, all 16 regions, seams, immutable zoom round-trip, escaping, chunk equivalence (longest generator step 4.91ms), offline source scan
20-seed Node p95 (no DOM): {"generationMs":329.71,"svgMs":14.52,"regionMs":37.63,"regionalSvgIncludingRefinementMs":77.96}
```

The retained final Node p95 generation and pure rendering are under the numerical 500/250 ms laptop limits; these do not establish actual laptop hardware or DOM paint performance. The final longest generator iterator step is 4.91 ms. Earlier whole-river work measured 19.32 ms before bounded yields were added; that issue is corrected without changing final fixture geometry.

#### Sample generation, exit 0

```text
1: 258227 SVG bytes; land cells=691, rivers=20, settlements=13, roads=13; generation=272.3ms render=19.7ms
42: 326860 SVG bytes; land cells=877, rivers=22, settlements=14, roads=12; generation=286.2ms render=16.2ms
storyforge: 297750 SVG bytes; land cells=829, rivers=17, settlements=15, roads=13; generation=223.1ms render=12.6ms
konoha: 280625 SVG bytes; land cells=758, rivers=21, settlements=14, roads=14; generation=237.4ms render=11.9ms
a-very-long-seed-string-0123456789: 366583 SVG bytes; land cells=985, rivers=23, settlements=18, roads=18; generation=328.6ms render=14.4ms
extremes: 489183 SVG bytes; land cells=1371, rivers=24, settlements=21, roads=22; generation=315.0ms render=21.9ms
```

#### PNG generation, exit 0

```text
PASS 1: samples/1.png (1400 x 875)
PASS 42: samples/42.png (1400 x 875)
PASS storyforge: samples/storyforge.png (1400 x 875)
PASS konoha: samples/konoha.png (1400 x 875)
PASS a-very-long-seed-string-0123456789: samples/a-very-long-seed-string-0123456789.png (1400 x 875)
PASS extremes: samples/extremes.png (1400 x 875)
```

#### Controller simulations, exit 0

```text
PASS simulated worker termination and stale response suppression
PASS simulated cancellation retains previous world
PASS controller failure retains previous world
PASS simulated blocked worker -> real chunked generator/renderer, fixture-identical
PASS chunked fallback cancellation retains previous world
PASS simulated silent-worker timeout retains previous world
```

Final read-only artifact recount, exit 0:

```text
PASS 1: final JSON/SVG digests, XML and PNG 1400x875; preserved round 2 digests unchanged
PASS 42: final JSON/SVG digests, XML and PNG 1400x875; preserved round 2 digests unchanged
PASS storyforge: final JSON/SVG digests, XML and PNG 1400x875; preserved round 2 digests unchanged
PASS konoha: final JSON/SVG digests, XML and PNG 1400x875; preserved round 2 digests unchanged
PASS a-very-long-seed-string-0123456789: final JSON/SVG digests, XML and PNG 1400x875; preserved round 2 digests unchanged
PASS extremes: final JSON/SVG digests, XML and PNG 1400x875; preserved round 2 digests unchanged
```

### Failed, corrected or skipped

- Initial round 3 contours still failed the strict coast check (`AssertionError: straight coast`, exit 1), e.g. `.1506` for seed `1` and later `.1406` for `42`: coarse noise and ellipse tangents were insufficient. Fine frequency-48 coast noise, seeded warping/inlets and separated offshore supports fix this. Final classification is 12 degrees and the .10 threshold is unchanged; all old fixtures still fail it.
- Initial coast-metric helper failed with `TypeError: ps.at is not a function` (exit 1). Root cause: coast records contain `.points`; the checker initially treated the records as arrays. Corrected the data access.
- New river check found a 9.2-degree outlet in `konoha` (`AssertionError: river mouth nearly tangent to coast`, exit 1). A first local mouth adjustment exposed two to four points outside land. Three point samples could miss a narrow water crossing; exact coast-intersection rejection, skipping unsafe bends/cuts and selecting a better local cached outlet correct the root cause. Final angles and zero outside points are reported above.
- A preliminary final-geometry generator probe measured 19.32 ms for a whole river's shore work in one iterator step. Added yields per mouth candidate, edge bend and smoothing batch. The final identical-geometry run measures 4.91 ms longest step.
- Browser execution was not retried in round 3. Prior `check-browser.mjs` failed (exit 1) with `Installed Chrome did not expose a local debugging target`; earlier direct launch returned `spawn EPERM`. Browser/DOM/physical laptop/phone evidence remains unavailable. File launch, sliders, hover/focus, zoom/Overview, map/dropdown distance, real worker restrictions/cancellation, downloads, self-check button, 360px layout, Chromium/Node equality and physical-device timing were not run in a browser; source, extracted Node core and controller simulations are the available evidence.
- App/npm and docs builds/tests were skipped for this experiment-only scope. Existing `/experiments/` ignore rule remains; no Git-index operation or commit was made.

### Remaining weaknesses and owner questions

The coastline still exposes coarse triangle corners and tiny land specks; some offshore shapes are rounded. Inlets can be exaggerated, maps have more sea / fewer separated eligible sites, and label leaders can extend into sea. Default samples fit 13-18 of 24 requested sites; extremes fits 21 of 64, with honest `insufficient-sites` warnings. Roads are still graph-angular; mountain density at extremes and imperfect tributary confluences remain. Font boxes and touch readability need browser/device checks. All six new PNGs were inspected by the Builder as implementation verification, not independent review.

Owner question: after viewing the new land outlines and islands, does the owner accept the round 3 direction? No further design decision or promotion was made here.

### Review / next

**Reviewer:** Pending, a different agent than the author. Manager reviews the scoped change and presents the prototype to the owner. Existing Phase A 1.8/1.10 browser/device checkboxes remain open. The claim is retained for Manager close. **Nothing in Phases B-D starts before owner viewing/acceptance and a new authorized handoff.**
