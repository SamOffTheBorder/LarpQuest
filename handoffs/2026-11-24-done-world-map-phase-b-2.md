# Done: world map Phase B follow-ups (2.1 to 2.6, round 2)

Author: Claude Sonnet 5.5 (Builder). Not reviewed yet; needs a different agent.

## What was done, by item

1. **Typed errors.** `WorldMapError` (stable `code`, human-readable message, `name = 'WorldMapError'`) and the `WorldMapErrorCode` union live in `types.ts`. Every throw in `generate.ts`, `region.ts`, `render.ts`, `sites.ts` and `routes.ts` now uses it. Messages keep the prototype text (`InvalidSeed: unpaired surrogate`, `InvalidParams: <key>`, and so on). All `.toThrow('Code')` assertions in `generate`, `region`, `render` and `routes` tests are now `.toThrow(expect.objectContaining({ code: '...' }))`. Parity still compares the error text with the prototype's.
2. **Cross-engine float risk.** `render.ts` glyph spacing and `terrain.ts` edge length no longer use `**`; both are plain multiplication. The same two expressions were changed in `experiments/world-map/index.html` (edge `lengthMetres` squares near line 296, glyph spacing near line 802) and nothing else there. Backup of the original: `%TEMP%\index.html.bak`. **No digest changed**: the port still matches the edited prototype, and the committed fixtures' `canonicalSha`/`svgSha` (for example `storyforge` canonical `95550ddc...ed808`, SVG `f6f0f8fb...3043`) still match, so the fixtures were not re-captured and `fixtures.ts` is unchanged. Before and after digests are therefore identical.
3. **Parity script.** `apps/web/scripts/world-map-parity.mjs`. Prototype world-core runs in a fresh `node:vm` context with only `TextEncoder`, `Math.random`/`Date` poisoned. The port is bundled in memory with the repo's existing esbuild (`write:false`) and loaded from a `data:` URL. It reads only the prototype html and the port sources, installs nothing and is not in `package.json`. It prints a pass/fail table and exits 1 on mismatch.
4. **Browser parity page.** `experiments/world-map/parity.html`: one self-contained file (prototype world-core and the fixture digests embedded; no network, no external script; the only URL in it is the SVG namespace string). It generates all 10 fixture worlds, hashes with an inline SHA-256 (works from `file://`, where `crypto.subtle` may be missing), checks canonical sha, whole-world SVG sha, the fixture tiles' region and SVG shas and the fixture routes (80 checks), and shows PASS/FAIL rows, the user agent, a SHA-256 and BigInt self-test and a "Run again" button. I could not open it in a real browser. I ran its script headlessly in a node stub of `document` against the same embedded data: `ALL PASS: pass=80 fail=0`. That proves the embedded data and logic, not browser behaviour. **2.6 is NOT ticked**: it needs the owner's desktop and phone results recorded in `FINDINGS.md`.
5. **`queryRoute` neighbour cache.** `routes.ts` builds the neighbour table once per world object (module-level `WeakMap<World, Neighbor[][]>`, `neighboursOf`). New test in `routes.test.ts` queries the same world repeatedly, in reverse, and a freshly generated world, and asserts identical results. The fixture route tests also still pass.
6. **Seed error message.** Uses the prototype's en dash (`InvalidSeed: use 1–128 UTF-8 bytes`); parity compares the error text and passes.
7. **Property tests.** `generate.test.ts` test renamed to `keeps the land bounding-box fill below 88%` (that is all it checks). New `invariants.test.ts` ports the round 3 metrics from `check-round3.mjs` and asserts, for each of the 10 fixture seeds: coast straight run <= 10% of the width (every coast line); river longest straight run <= 64000 and shore-tangent run <= 48000; river mouth angle >= 15 degrees; label boxes expanded by 6 units clear of every mountain glyph (read from the SVG `atlas-layout` metadata, since `atlasLayout()` alone does not return glyphs); all water drains to the ocean (50 tests). Already covered earlier and kept: river points on land (`generate.test.ts`). Caveats: the measurement code uses `Math.hypot`/`Math.asin` (test-only, not the generator); these are fixture-seed checks, not a proof for all seeds; I did not mutation-test that each assertion fails on a deliberately broken world.

## Files changed

- `apps/web/src/lib/world-map/`: `types.ts`, `generate.ts`, `region.ts`, `render.ts`, `sites.ts`, `routes.ts`, `terrain.ts`, `generate.test.ts`, `region.test.ts`, `render.test.ts`, `routes.test.ts`, new `invariants.test.ts`
- New: `apps/web/scripts/world-map-parity.mjs`, `experiments/world-map/parity.html`
- Edited: `experiments/world-map/index.html` (two expressions only)
- `openspec/changes/procedural-world-map/tasks.md`: unchanged this round (2.1 to 2.5 ticked earlier, 2.6 open)
- Helper files for building and headlessly running the page live in my scratchpad, not the repo (`build-parity.py`, `run-parity-html.mjs`). Re-generating `parity.html` after a fixture change means re-running the builder; ask if you want it committed.

## Checks (from `apps/web`)

`npx vitest run`:
```
 Test Files  214 passed (214)
      Tests  2836 passed | 1 skipped (2837)
   Duration  15.14s
```
An earlier run in the same session had one file, `src/lib/engine/stories.test.ts`, fail with a parse error ("Unterminated string", line 459). That file is not mine and is being edited elsewhere; the latest run passes. `src/lib/world-map` alone: 5 files, 152 tests passed.

`npm run typecheck`:
```
src/lib/ai/roles.test.ts(530,41): error TS2339: Property 'passes' does not exist on type '{}'.
```
This is the only error and is **failing**. It is in `src/lib/ai/roles.test.ts`, an uncommitted change from other work (git shows it modified), outside my scope, and I did not touch it. No type errors in `src/lib/world-map` or the script.

`node scripts/world-map-parity.mjs`:
```
PASS  error text: fromDescriptor bad version
PASS  error text: renderSvg bad style

TOTAL pass=249 fail=0
EXIT=0
```

## Skipped or open

- 2.6 browser evidence: pending the owner opening `experiments/world-map/parity.html` on desktop and phone and recording results in `experiments/world-map/FINDINGS.md`.
- The typecheck error in `roles.test.ts` needs its owner.
- `npm run build` was not run (instructed).
- No git commands that change anything were run; nothing committed.
