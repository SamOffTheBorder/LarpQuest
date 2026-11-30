# Builder handoff: Hunter x Hunter campaign map from the world-map generator (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-hxh-world-map.md

## Goal

The owner asked for map generation, "particularly one for the hunter x hunter map right now". Produce a viewable map for the HxH campaign: a generated base from the existing world-map generator, with the campaign's named places pinned on it. The map lives in the app library as pure code and as an SVG file the owner can open now. The in-app story map page (Phase C/D of the spec) is a later job.

## Read first

- `openspec/changes/procedural-world-map/` (proposal, design, `specs/`, `tasks.md`; task 3.1 is the base for this job)
- `handoffs/2026-11-24-done-world-map-phase-b-2.md` and `handoffs/2026-11-24-done-world-map-phase-b-review.md`
- `apps/web/src/lib/world-map/` (all files) and `apps/web/scripts/world-map-parity.mjs` (how a script loads the library)

## Scope

1. **Pins (task 3.1, pure part only):** `apps/web/src/lib/world-map/overrides.ts` and `overrides.test.ts`. Strict, bounded validation of hand-authored pins (name, x/y in km, kind such as city, island, mountain, region), exact pin placement, and water rejection (a land pin in water is reported, never moved silently). The renderer draws pins and their labels. Test with invented names only. No database, bindings or history; those are tasks 3.2 onward.
2. **Seed fit:** a pure function that tries a bounded list of seeds and scores how well each base fits the pins: land pins on land, island pins on landmasses not shared with the main continent pins, and pins that the source says are near each other close together. Return the best seed and its score; the result must be deterministic.
3. **Scale:** the campaign world is far larger than the 1000 km default. Use the largest width the spec allows; if the spec bounds stop a sensible scale, say so in the done note rather than changing the bounds.
4. **Campaign pins file:** read only `HunterXHunterLarp/obsidian/Hunter x Hunter larp/03 World/Guide/The map in words.md`. Take place names and their stated relative positions (direction, distance, coast, island, near). Skip any section headed Secret, GM or similar, and do not open any other campaign file. Write the pins to `HunterXHunterLarp/obsidian/Hunter x Hunter larp/03 World/Map/hxh-map-pins.json`, with a `source` field per pin quoting no more than the place name and the direction words used.
5. **Script:** `apps/web/scripts/world-map-campaign.mjs`, which takes a pins file and an output folder, runs the seed fit, and writes `map.svg` and `map-descriptor.json`. Run it once for the HxH pins and write the output to `HunterXHunterLarp/obsidian/Hunter x Hunter larp/03 World/Map/`. Add a short `03 World/Map/Map.md` that embeds the SVG, states it is a generated approximation (not canon terrain), and lists the seed and fit score. Use LF line endings.

## Out of scope

- No migration, no route or page in the app, no change to `context.ts` or `turns.ts`.
- No terrain sculpting to force canon coastlines; exact canon terrain is a non-goal in the proposal. If the fit is poor, report it and list options for the owner.
- Do not edit `src/lib/engine/character-refs*`, `chapter-illustration*`, Voice Lab files or settings pages; other agents are working there.

## Rules

- Project rules 1-8; no conditionals on genre, universe or media type. Campaign names exist only in the pins file, never in library code or tests.
- The campaign folder is not tracked by git; keep it that way (no git commands at all).
- Never quote campaign text in the done note beyond place names. List every pinned place name in the done note so the owner can confirm none of them should stay hidden from players.
- No new dependencies, no `.env*` reads, no build, database or supabase commands, no model calls (the generator uses none). Do not restart the owner's processes.

## Acceptance checks

- Tests cover pin validation limits, water rejection, label rendering and escaping, and a deterministic seed fit.
- The same pins file produces a byte-identical SVG on a second run (show both digests).
- From `apps/web`, run `npx vitest run src/lib/world-map`, `npm run typecheck` and `npm test`, and `node scripts/world-map-parity.mjs`. Paste the real tails.

## If blocked

Write the done note saying what blocked you, then stop.
