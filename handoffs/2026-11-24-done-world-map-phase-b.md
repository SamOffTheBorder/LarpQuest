# Done: procedural-world-map Phase B (tasks 2.1 to 2.6)

Author: Builder subagent (Claude Sonnet 5.5). Needs review by a different agent. No git commands run; nothing committed.

## Per task

All files are in `apps/web/src/lib/world-map/`. Ported from `experiments/world-map/index.html` (`<script id="world-core">`).

- 2.1 `types.ts`, `random.ts`, `generate.ts` (plus `styles.ts` data). FNV-1a over UTF-8, Mulberry32 keyed streams, BigInt isqrt, canonical JSON, noise, heap, descriptor `validate`, `GENERATORS['world-v1']` registry, `fromDescriptor`. Done.
- 2.2 `terrain.ts`: mesh, shape, elevation, drainage, coasts, rivers, climate. Invariant tests in `generate.test.ts`. Done.
- 2.3 `sites.ts`, `routes.ts`: settlements, names, Dijkstra/Kruskal roads, `queryRoute`. Tests in `routes.test.ts`. Done.
- 2.4 `region.ts`: 4x4 refinement, Sutherland-Hodgman clipping. Tests in `region.test.ts`. Done.
- 2.5 `render.ts`, `styles.ts`: pure SVG string, all labels escaped. Tests in `render.test.ts`. Done.
- 2.6 `fixtures.ts` and Node poisoned-ambient test: done. Browser cross-run: NOT done (see gaps). Task 2.6 left unchecked in tasks.md. Tasks 2.1 to 2.5 ticked.

## Parity

Fixtures were produced by running the prototype's own core (headless `node:vm` loader with poisoned `Math.random`/`Date`) over 10 seeds (`1`, `storyforge`, `extremes`, `islands`, and others): sha256 of canonical world JSON, sha256 and byte length and element count of SVG, counts, a route, and for 4 seeds tiles 0, 5, 10, 15 (region sha, counts, tile SVG sha). The TS port matches every one with no fixture edits. The capture script lives only in the session scratchpad, not the repo.

## Checks (from apps/web)

- `npx vitest run src/lib/world-map`: 4 files, 101 tests passed.
- `npx vitest run` (whole suite): Test Files 211 passed (211); Tests 2734 passed | 1 skipped (2735).
- `npm run typecheck`: `tsc --noEmit`, no errors.
- `npm run build` not run (instructed).

## Gaps

- Real browser evidence not captured; `experiments/world-map/` is read-only for me and no browser was driven. `FINDINGS.md` not touched. Node-only parity is shown; cross-engine (browser) identity is unproven.
- Tasks 1.8 and 1.10 remain unchecked. Phase B does not mechanically depend on them (the port needs only the accepted code and fixtures), but the owner acceptance is recorded elsewhere, not in those tasks.
- Some test invariants are approximations: bbox fill below .88 is checked; the straight-coast, river-straight-run, mouth-angle and glyph-clearance round 3 checks are covered only through digest parity with the prototype, not as separate assertions.

## Design problems found (not silently changed)

1. The design's test seeds differ from the prototype's samples; fixtures use the prototype's.
2. The prototype keeps floats in `landAt`, `insideRiverSegment`, the mouth-approach score, `fmt`, and renderer river width/length; `hours`/`days` are float divisions; `extent` mixes BigInt isqrt with float division. The port reproduces these verbatim for byte parity. This conflicts with the "no float paths the prototype kept in integers" wording only where the prototype itself used floats; needs an owner policy on whether float paths are acceptable cross-engine (IEEE doubles with +,-,*,/ and floor are deterministic; transcendental functions would not be).
3. Round 3 changed the unshipped v1 algorithm, so world-v1 is whatever the accepted prototype does.
4. Seed error text uses an ASCII hyphen where the prototype had an en dash.
5. `queryRoute` recomputes adjacency per call (perf only).
6. Whole-world glyph rng stage is the string `glyph:null`, kept for parity.

## Phase C needs from owner

- Decide tasks 1.8 and 1.10.
- Browser cross-run evidence for `FINDINGS.md` (or accept Node-only).
- Float-path policy (item 2).
