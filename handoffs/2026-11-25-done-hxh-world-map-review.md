# Done: review of HxH campaign world map (2026-11-25)

Reviewer: Claude Opus (Builder was Claude Sonnet). Brief: `handoffs/2026-11-25-reviewer-hxh-world-map.md`.
Read-only review. Only this note was written. Campaign files opened: `hxh-map-pins.json` (top of file only), `map-descriptor.json`, `map.svg` (hash and element counts only). No git, build, database or supabase commands, no model calls, no `.env*` reads.

## Verdict

APPROVE, with three small fix-now items (F1-F3) that can go in a follow-up and one owner decision (O1). Nothing found that can crash the renderer or inject markup from the pins file through the script path.

## Checks (from apps/web, real tails)

- `npx vitest run src/lib/world-map`: `Test Files 6 passed (6)`, `Tests 168 passed (168)`.
- `node scripts/world-map-parity.mjs`: `TOTAL pass=249 fail=0`.
- `npm run typecheck`: `tsc --noEmit`, no output, exit 0.
- `npm test`: `Test Files 233 passed (233)`, `Tests 3030 passed | 1 skipped (3031)`. The `cf-safety` timeout from the Builder's run did not recur.
- Output match: `map.svg` SHA-256 `2da09b34...c8be445` equals `svgSha256` in `map-descriptor.json` and the Builder's digest. The SVG has 23 `class="pin` groups, 3 `pin-rejected`, 23 `data-pin-label`, and ends with `</svg>`. The descriptor matches the code: 255 candidates (85 seeds x 3 variants), 20 placed, 3 rejected, breakdown 20/23 land, 0/3 island, 10/11 near.

## Answers

1. **Validation:** strict and bounded. Unknown and missing keys are rejected, ids match a regex and must be unique, names are 1-80 codepoints with no C0/C1/U+2028/2029 and no padding, coordinates must be finite and inside the sheet (never clamped), kinds come from an allow-list, near is at most 16 known ids that are not the pin itself, source is at most 200 chars, and the payload is at most 128 KiB with 256 pins at most. `__proto__` from JSON.parse is an own key, so it is rejected as unknown. Every interpolated name, id, kind and status in `renderPins` goes through `esc` (`&<>"'`); marker paths and colours come from frozen data. Gaps: F1 and F2.
2. **Determinism:** yes. Pins are sorted by id, the component lookup uses a vertex-id tie-break, the main continent uses a component-id tie-break, near pairs are sorted, the score is integer, and the best candidate needs a strictly higher score, so the earliest wins ties. The search is capped at 256 candidates (`InvalidSeedList`) and the script caps seedCount at 85. The two-run identical digests are consistent with this.
3. **Engine rule:** clean. A grep of `src/lib/world-map` for hxh/hunter/campaign place names/genre/universe finds only an existing "not genre" comment in `terrain.ts`. `ISLAND_KINDS` and `PIN_MARKS` dispatch on pin kind through data. The campaign specifics (the `hxh-` seed prefix and the variant list) live in the script, which is allowed.
4. **Water pins:** listed, not moved, reported honestly in the descriptor `rejected`, drawn dashed in red and labelled "(in water, not placed on land)". Note: it is 3 of **23** pins, not 26. See O1.
5. **Tests fail without their code:** mostly yes. Removing any validation check, the escaping, the water rejection or the candidate bound makes a test fail. Weak spots are in F3.

## Findings (ranked)

### F1 (fix-now, low): `validatePins` does not validate its `widthKm` argument
`apps/web/src/lib/world-map/overrides.ts:64-84`. With `widthKm` undefined, NaN or Infinity, `x > widthKm` is false, so any non-negative x or y passes. `resolvePins` (line 123) then uses the world's own `widthKm`, which may differ from the value used for validation. The script is safe today only because `fitSeeds` -> `generateWorld` later throws `InvalidParams` on a bad width (and `landAt` clamps off-sheet points, so nothing crashes). Fix: reject `widthKm` unless it is a safe integer inside `BOUNDS.widthKm` (100..10000), and add a test. Optionally have `resolvePins` assert that the pins were validated against the same width.

### F2 (fix-now, low): names may contain characters that are invalid in XML
`overrides.ts:61`. `CONTROL` blocks C0/C1 but allows U+FFFE/U+FFFF (XML non-characters) and lone surrogates. A name containing them produces an SVG that XML parsers reject (lone surrogates become U+FFFD when written as UTF-8). Bidi overrides (U+202A-202E, U+2066-2069) are also allowed and can visually reverse a label. Not markup injection, but it breaks "a bad pins file cannot break the SVG". Fix: add `￾￿`, `‪-‮` and `⁦-⁩` to the regex, reject lone surrogates (`/\p{Cs}/u` or a well-formed check), and add a test.

### F3 (fix-now, low): seed-fit tests do not pin down the scoring
`apps/web/src/lib/world-map/overrides.test.ts:153-170`.
- `scores deterministically` asserts only 0..1000 and `landTotal`. Inverting the island rule (`!== main` to `=== main`), dropping the island pass on near pairs or changing the weights would still pass. Assert the exact breakdown and score for the fixture (for example landOk 2/3, islandOk 0/1, nearOk 1/1).
- The tie-break check `fitSeeds(pins, ['pins-1', 'pins-1'])` cannot fail: both candidates are the same seed. Use two different seeds with an equal score (for example an empty pin list, where every score is 1000) and assert that the first wins.
- `r1.seed === r2.seed` holds for any pure function. It is fine as a smoke check, but it does not test selection.

### F4 (note, no action needed): wording and script wrapper
- The Builder's done note says near pairs score when they are "close together". The code (`fit.ts:65`) scores them when both are on one landmass, and any pair with an island pin always passes, whatever the distance. Fix the wording, or add a distance check later if that is what was meant.
- The script reads `format` and `title` from the wrapper without checking them. `title` goes only into the descriptor JSON, never into the SVG, so there is no injection risk. A one-line check on the wrapper keys and the `world-pins-v1` format would match the strictness of the pin validation.

### O1 (owner-decision): island fit (0 of 3) and the three water pins
For a first map, 3 of 23 pins in water, listed honestly, is acceptable. But the fit gives islands very little weight: the maximum score here is 69 land + 6 island + 11 near = 86 points, so islands are about 7% of it. This is why the best base put Zevil Island on the main continent and left Greed Island and Whale Island in the sea. The rejected Karsa Deep is a "deep" landmark, so water may even be correct for it. Options:
- (a) Accept as is (the map is labelled as a generated approximation).
- (b) Re-run with one variant and up to 256 seeds, which needs only a script change, or raise the island weight (for example island 6) so that a base with offshore land wins. That changes a library constant, but no branching.
- (c) Move the island pins by hand to land in this base.
- (d) Add a pin kind such as "sea" for places that belong in water, so they are not counted as failures.

Recommendation: (b) with a higher island weight first, since it is cheap and deterministic, then (c) for anything still in water.

## Open questions for the owner

- O1 above.
- The Builder's list of 23 pinned names still needs your check that none should stay hidden from players (from the Builder's done note).
