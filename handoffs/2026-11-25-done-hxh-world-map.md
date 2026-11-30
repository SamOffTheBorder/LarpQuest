# Done: Hunter x Hunter campaign map (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-hxh-world-map.md`. Needs review by Claude Opus.

## What was done

- Pins (task 3.1, pure part): strict bounded validation, exact placement, water rejection (reported in `rejected`, never moved), pin drawing with labels in the renderer.
- Seed fit: pure and deterministic. It scores land pins on land (weight 3), island pins on landmasses not shared with the main continent (2) and near pairs close together (1), as an integer 0..1000. Ties go to the earliest candidate. At most 256 candidates (seeds x parameter variants), else `InvalidSeedList`.
- Scale: used `widthKm` 10000, the spec maximum (sheet 10000 x 6250 km). The bounds did not block a sensible scale, so nothing was changed.
- Campaign pins file, script and one run, plus `Map.md` (LF).

## Files changed

- `apps/web/src/lib/world-map/types.ts` (added error codes `InvalidPins`, `InvalidSeedList`)
- `apps/web/src/lib/world-map/overrides.ts` (new), `overrides.test.ts` (new, 16 tests, invented names only; also covers seed fit and pin rendering)
- `apps/web/src/lib/world-map/fit.ts` (new)
- `apps/web/src/lib/world-map/render.ts` (added `renderPins`, `renderSvgWithPins`, import of the `PinResolution` type; the base `renderSvg` is unchanged)
- `apps/web/scripts/world-map-campaign.mjs` (new)
- `HunterXHunterLarp/obsidian/Hunter x Hunter larp/03 World/Map/`: `hxh-map-pins.json`, `map.svg`, `map-descriptor.json`, `Map.md`

No git commands were run. No campaign names appear in library code or tests.

## Campaign run

Seed `hxh-49`, landPermille 650, fit score 813 of 1000 (255 candidates, 19.5 s).

- Land pins on land: 20 of 23.
- Island pins on their own landmass: 0 of 3.
- Near pairs close: 10 of 11.
- Pins in water on this base (listed, drawn as dashed markers, not moved): Greed Island, Karsa Deep, Whale Island.

Determinism: two runs, output to the Map folder and to a scratch folder, gave identical digests.

- map.svg run 1: `2da09b3477e28410a11e253750ea4a36156564a17c918dc06754e29cba8be445`
- map.svg run 2: `2da09b3477e28410a11e253750ea4a36156564a17c918dc06754e29cba8be445`
- map-descriptor.json both runs: `7a524bb83c6c23a672cd2f26f03fdbe5868a777db85f64d144ee9516f33309e6`

## Checks (from apps/web)

- `npx vitest run src/lib/world-map`: Test Files 6 passed (6), Tests 168 passed (168).
- `npm run typecheck`: `tsc --noEmit`, no output, exit clean.
- `node scripts/world-map-parity.mjs`: `TOTAL pass=249 fail=0`.
- `npm test`: FAILED 1 of 3022. Final tail: `Test Files 1 failed | 231 passed (232)`, `Tests 1 failed | 3020 passed | 1 skipped`. The failure is `src/cf-safety.test.ts > Cloudflare build safety > runs the guard with app and repository root paths and rejects env entries`, `Test timed out in 5000ms` (it spawns processes; 6.5 s). Not in files I touched. An earlier full run also showed exactly 1 failed file (same count pattern), so it looks like a load-dependent timeout, but I did not confirm it passes in isolation. Treat as an open item.

## Pinned place names (all 23; confirm none should stay hidden from players)

Yorknew City, Heavens Arena, Republic of Padokea, Kukuroo Mountain, Dolle Harbor, Zaban City, Whale Island, Zevil Island, Milsy Wetlands, Visca Forest Preserve, Trick Tower, Port Verrow, Verrow Reach, Tolme Monastery, Karsa Deep, Kakin Empire, World Tree, Jappon, Mitene Union, East Gorteau, West Gorteau, Peijin, Greed Island.

Skipped (no stated position in the guide, or not a place): Meteor City, Lukso Province, Swaldani City, Lake Mobius, the V5 nations, the Dark Continent, and the Ashfall Line (a railway). Secret/GM sections were not used. Only `The map in words.md` was read.

## Caveats and open questions

- Pin km positions are my placeholder layout derived from relative words only (direction, near, coast, island). They are not measured and not canon. The owner may want to adjust them.
- Island fit is 0 of 3: two island pins fell in water and Zevil Island landed on a landmass shared with the main-continent pins. Options: allow more seeds or parameter variants (raise the 256 cap), move island pins by hand, or accept a base with more archipelago. No terrain sculpting was done.
- The generated map title comes from the base ("Seluholm Reach"), not from the campaign.
- Fixed the byte-level corruption I introduced while writing (NUL bytes in `render.ts` and `fit.ts`); both are now clean, and `render.ts` keeps CRLF.
