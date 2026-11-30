# Reviewer handoff: HxH campaign world map (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-hxh-world-map-review.md

## Read first

- The Builder's done note: `handoffs/2026-11-25-done-hxh-world-map.md` (it names its brief)
- Changed code: `apps/web/src/lib/world-map/overrides.ts`, `overrides.test.ts`, `fit.ts`, `render.ts` (`renderPins`, `renderSvgWithPins`), `apps/web/scripts/world-map-campaign.mjs`
- Outputs live under the campaign folder `HunterXHunterLarp/.../03 World/Map/`. You may open only `hxh-map-pins.json`, `map-descriptor.json` and `map.svg` there, to check they match the code. Open no other campaign file and quote none.

## Questions to answer

1. Pin validation: strict and bounded (names, coordinates, counts, sizes)? Can a bad pins file crash the renderer or inject markup into the SVG (escaping of names)?
2. Determinism: same input gives byte-identical SVG; the seed search is bounded and deterministic.
3. Engine rule: no conditionals on genre, universe or a specific campaign in `src/lib/world-map/`. Campaign-specific data stays in the pins file and the script.
4. Water pins listed, not moved, and reported honestly. Is 3 of 26 pins in water acceptable for a first map, or should the fit weight islands more? Mark that owner-decision if it is a judgment call.
5. Do the new tests fail without their code?

## Rules

- Read-only review: write only your done note.
- No git, build, database or supabase commands, no real model calls, no `.env*` reads.
- Other Builders are editing `chapter-illustration*`, `turns.ts`, `chapter-images.tsx` and usage meter files. If a test fails there, say so and judge this change on its own diff. `src/cf-safety.test.ts` timed out once under load; it passes alone.
- Run `npx vitest run src/lib/world-map`, `node scripts/world-map-parity.mjs`, `npm run typecheck` and `npm test` from `apps/web`; paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
