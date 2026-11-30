# Done: review of procedural-world-map Phase B (TS port)

- Reviewer: Claude Opus (Reviewer subagent; did not write the port, which was Claude Sonnet)
- Date: 2026-11-24
- Builder note reviewed: `handoffs/2026-11-24-done-world-map-phase-b.md`
- Code reviewed: `apps/web/src/lib/world-map/*.ts` (types, random, generate, terrain, sites, routes, region, render, styles, fixtures and the four test files) against `experiments/world-map/index.html` `<script id="world-core">`.

## Verdict: APPROVE (Phase B, tasks 2.1-2.5)

The port matches the prototype exactly on everything I checked, including 5 descriptors that are not in the fixtures: 108 of 109 comparisons matched. The only difference is one character in an error message. Nothing below blocks Phase B. Task 2.6 is correctly left unchecked, and Phase C stays gated on the items listed at the end.

## Findings

| # | File:line | Finding | Mark |
|---|---|---|---|
| 1 | `generate.ts:28-44,94,97`; `region.ts:84`; `render.ts:121,143`; `routes.ts:64`; `sites.ts:27` | Every error is a plain `new Error('<Code>[: detail]')`. Callers can only tell errors apart by matching the message text, and some messages carry a suffix (`InvalidSeed: unpaired surrogate`, `InvalidParams: k`). This matches the prototype, so parity is fine, but the Phase C adapters and API routes need a stable code to branch on. Before Phase C depends on these errors, add a `WorldMapError extends Error` with a `code` union (`InvalidSeed`, `InvalidParams`, `InvalidDescriptor`, `UnsupportedWorldVersion`, `UnsupportedStyle`, `InvalidTile`, `UnknownSite`, `NameCapacity`, `LabelCapacity`) and keep the same message strings, so the tests and fixtures stay valid. | owner-decision (recommend yes, before Phase C) |
| 2 | `render.ts:309` | The glyph-spacing test uses `(p.x-q.x) ** 2 + (p.y-q.y) ** 2 < spacing*spacing` on fractional screen coordinates. ECMAScript lets each engine approximate `**` for non-integer bases, so a different engine could in principle flip a near-equal comparison and drop or keep a mountain or forest glyph. That would change the SVG bytes but not the world. The prototype has the same expression (index.html ~802), and this is the only cross-engine float risk I found in output-affecting code. Changing it to `dx*dx+dy*dy` is exact IEEE and would probably give identical V8 output, but it has to change in both the prototype and the port, with the fixtures re-checked. | owner-decision |
| 3 | `terrain.ts:109` | `(va.x-vb.x) ** 2` is applied to integer differences up to about 22,400, so the square stays far below 2^53. This is exact in every engine in practice, but `dx*dx` is clearer and spec-exact. Same both-sides rule as #2. | owner-decision (low) |
| 4 | `routes.ts:65` (also `generate.ts:70`, `render.ts:269`) | `queryRoute` rebuilds `adjacency(world)` on every call: about 7.8k edges plus a sort, a few ms. That is acceptable at Phase D's 28-pair cap. If routes become per-request in the API, cache it with a `WeakMap<World, Neighbor[][]>`. | fix later (before Phase D) |
| 5 | `generate.ts:37` | The seed error message uses an ASCII hyphen (`1-128`) where the prototype uses an en dash (`1–128`). This is the only diff in my parity run. It is cosmetic, and the builder disclosed it. Either copy the en dash back or record it as an accepted difference. | fix-now (trivial) or accept |
| 6 | `generate.test.ts:69-78` | The test is named "bounds the bounding-box fill **and coast straightness**" but asserts only the bounding-box fill (< 0.88). Nothing checks coast straightness. Rename it or add a straight-run check. | fix-now (trivial) |
| 7 | tests generally | Straight-coast suppression, river run lengths and mouth angle (`terrain.ts` `mouthApproach` ~223), and label clearance from glyphs and rivers are covered **only** by digest parity with the prototype (canonical and SVG sha256). That gives regression protection but no invariant protection: if the prototype were wrong, the port would be wrong in the same way. Direct tests exist for: no label-label overlap (`render.test.ts:86`), interior river points on land (`generate.test.ts:61`), the drainage DAG, boundary water, island unreachability, and width scaling. | owner-decision (add invariant tests in 2.6 or Phase C) |

Checked with no finding:
- **Rule 1.** No genre, universe or media-type conditionals anywhere. Style, names, travel factors and biomes are frozen data tables (`styles.ts`, the BIOMES predicates in `terrain.ts`). `['snow','alpine'].includes` in `sites.ts` is a biome filter.
- **Renderer safety.**
  - `esc` (`render.ts:21`) covers `& < > " '`. Every string that comes from the world (world name, site id and name in `data-*`, `aria-label`, `<title>` and `<text>`, river id, biome title, descriptor and layout metadata) goes through `esc`. The port also escapes `data-river`, which the prototype left raw.
  - The values left unescaped are numbers (`fmt`, `scaleKm`, tile index after `tileBounds` validation) or frozen style constants.
  - The SVG contains no `<script>`, no `on*` attribute, no `foreignObject` and no external URL. `<use href>` targets only the internal `#mountain` and `#forest` symbols, and `<style>` holds only hover CSS.
  - A hostile-name test exists (`render.test.ts:26`).
- **Unsafe ambient APIs.** None in the port: no `Math.random`, `Date`, `toFixed`, `localeCompare`, `Intl` or transcendental `Math.*`. Sorts use explicit `<`/`>` or default code-unit order. Canonical JSON key order is UTF-16 code unit order, which is locale-free.
- **Hard caps.**
  - Fixed 65x41 mesh (2665 vertices, 5120 triangles).
  - `settlementCount ≤ 64` (so at most 64 Dijkstra runs in `buildRoads`).
  - 256 name attempts, then `NameCapacity`.
  - 24 shape trials.
  - Bounded label fallback scan (about 25x61), then `LabelCapacity`.
  - Tiles 0-15.
  - Seeds 1-128 UTF-8 bytes; params are safe integers within BOUNDS; unknown keys and prototype keys (`constructor`) rejected through `hasOwnProperty`.
  - The `for(;;)` in `joinCoasts` terminates through its used-set.
- **Scope.**
  - Only `apps/web/src/lib/world-map/` (new, untracked) and the `tasks.md` ticks for 2.1-2.5 belong to this change. 2.6 is still unchecked.
  - `experiments/` is unchanged.
  - No package.json or lockfile change.
  - Other modified files in the tree belong to other rounds and were ignored as briefed.

## Commands run (real tails)

From `apps/web`:

```
$ npx vitest run src/lib/world-map
 Test Files  4 passed (4)
      Tests  101 passed (101)
   Duration  1.97s (transform 273ms, setup 0ms, import 404ms, tests 5.30s, environment 0ms)
VITEST_EXIT=0

$ npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
TYPECHECK_EXIT=0
```

## Parity result (independent, Node 'vm', not browser)

**Method.**
- The script extracts only the text of `<script id="world-core">` from `experiments/world-map/index.html` and evaluates it in a fresh `node:vm` context. The context has only `TextEncoder`. It has no `require`, `process`, `fs`, `fetch` or DOM, and `Math.random`, `Date` and `Date.now` are poisoned to throw.
- The port is bundled from `src/lib/world-map` with the repo's installed `esbuild` into the scratchpad. Nothing was installed.
- Same descriptor on both sides.

**Descriptors.**
- Not in the fixtures: `review-alpha`, `zz-9`, `Ünïcødé map ☂` (multi-byte and astral-plane UTF-8), and `review-params` with `{landPermille:750, mountainPermille:0, settlementCount:64, widthKm:100}` (bounds corners).
- `review-sparse` with `{200, 500, 3, 10000}` (the opposite corners).
- In the fixtures: `storyforge`, `islands`.

**Per descriptor** (15 comparisons each, all MATCH for all 7):
- world `canonical()` sha256;
- land/river/site/road counts;
- whole-world SVG string equality (118,874 to 433,277 chars);
- the port's `renderSvg` fed the **prototype's** world object, compared with the prototype SVG (isolates the renderer);
- `region()` canonical and tile SVG for tiles 0, 5, 10 and 15;
- `atlasLayout()` canonical;
- `queryRoute` for two site pairs, with full JSON equality of length, effort, hours, days, vertex and edge ids.

**Error-message text.**
- MATCH: `validate` with an unknown param, `fromDescriptor` with a bad version, `renderSvg` with a bad style.
- DIFF: `validate('')`, the en dash vs hyphen (finding #5).

**Totals.** `TOTAL match=108 diff=1`. The script exits 1 because of that single cosmetic diff.

**Not covered by this run.**
- A `no-land-route` result is not exercised by my chosen pairs. The committed fixtures (4 cases) and `routes.test.ts:39` cover it.
- Browser engines (2.6) are not covered. Parity here is **verified for Node/V8 only**. Cross-engine parity is **unverified**.

Script (`C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\parity.mjs`):

```js
// Independent parity check: prototype world-core (experiments/world-map/index.html) vs the TS port.
// Reviewer script, lives only in the scratchpad. Prototype runs in node:vm with no require/process/fs/network,
// with Math.random and Date poisoned. The port is bundled with the repo's own esbuild into the scratchpad.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = 'C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest';
const SCRATCH = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1');
const sha = (s) => createHash('sha256').update(s).digest('hex');

// 1. Prototype: extract only <script id="world-core"> and evaluate it in an empty context.
const html = readFileSync(`${REPO}/experiments/world-map/index.html`, 'utf8');
const m = html.match(/<script id="world-core">([\s\S]*?)<\/script>/);
if (!m) throw new Error('world-core script not found');
const ctx = vm.createContext({ TextEncoder }); // no require, process, fetch, document, fs
vm.runInContext(`Math.random=()=>{throw new Error('ambient random')};
  Date=function(){throw new Error('ambient Date')}; Date.now=()=>{throw new Error('ambient Date.now')};
  var performance=undefined, fetch=undefined, XMLHttpRequest=undefined;`, ctx);
const Atlas = vm.runInContext(m[1] + '\n;Atlas', ctx, { timeout: 120000 });

// 2. Port: bundle a small entry with the repo's esbuild (no install).
const req = createRequire(`${REPO}/apps/web/package.json`);
const esbuild = req('esbuild');
const W = `${REPO}/apps/web/src/lib/world-map`;
const entry = `${SCRATCH}/port-entry.ts`;
writeFileSync(entry, `export * from '${W}/generate'; export * from '${W}/random'; export * from '${W}/routes';
export * from '${W}/region'; export * from '${W}/render';`);
const out = `${SCRATCH}/port-bundle.mjs`;
esbuild.buildSync({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const Port = await import(pathToFileURL(out).href + '?t=' + Date.now());

// 3. Cases: 4 non-fixture descriptors (one with non-default params) + 2 fixture seeds.
const cases = [
  { seed: 'review-alpha', fixture: false },
  { seed: 'zz-9', fixture: false },
  { seed: 'Ünïcødé map ☂', fixture: false },
  { seed: 'review-params', params: { landPermille: 750, mountainPermille: 0, settlementCount: 64, widthKm: 100 }, fixture: false },
  { seed: 'review-sparse', params: { landPermille: 200, mountainPermille: 500, settlementCount: 3, widthKm: 10000 }, fixture: false },
  { seed: 'storyforge', fixture: true },
  { seed: 'islands', fixture: true },
];
const TILES = [0, 5, 10, 15];
let pass = 0, fail = 0;
const rows = [];
function cmp(label, a, b) {
  const ok = a === b;
  ok ? pass++ : fail++;
  rows.push(`${ok ? 'MATCH' : 'DIFF '} ${label}${ok ? '' : `  proto=${String(a).slice(0, 80)} port=${String(b).slice(0, 80)}`}`);
}
function tryRun(f) { try { return f(); } catch (e) { return 'THROW:' + e.message; } }

for (const c of cases) {
  const tag = `[${c.seed}${c.params ? ' +params' : ''}${c.fixture ? ' fixture' : ''}]`;
  const pw = tryRun(() => Atlas.generateWorld(c.seed, c.params));
  const tw = tryRun(() => Port.generateWorld(c.seed, c.params));
  if (typeof pw === 'string' || typeof tw === 'string') { cmp(`${tag} generate`, String(pw).slice(0, 60), String(tw).slice(0, 60)); continue; }
  cmp(`${tag} world canonical sha256`, sha(Atlas.canonical(pw)), sha(Port.canonical(tw)));
  cmp(`${tag} counts land/rivers/sites/roads`,
    [pw.vertices.filter((v) => v.land).length, pw.rivers.length, pw.sites.length, pw.roads.length].join('/'),
    [tw.vertices.filter((v) => v.land).length, tw.rivers.length, tw.sites.length, tw.roads.length].join('/'));
  const ps = Atlas.renderSvg(pw), ts = Port.renderSvg(tw);
  cmp(`${tag} whole-world SVG string-equal (${ps.length} chars)`, ps === ts ? 'eq' : sha(ps), ps === ts ? 'eq' : sha(ts));
  // cross-feed: port renderer on the prototype's world object
  cmp(`${tag} port renderSvg(protoWorld) == proto SVG`, sha(ps), sha(Port.renderSvg(JSON.parse(JSON.stringify(pw)))));
  for (const t of TILES) {
    cmp(`${tag} tile ${t} region canonical`, sha(Atlas.canonical(Atlas.region(pw, t))), sha(Port.canonical(Port.region(tw, t))));
    cmp(`${tag} tile ${t} SVG`, sha(Atlas.renderSvg(pw, 'parchment-v1', t)), sha(Port.renderSvg(tw, 'parchment-v1', t)));
  }
  cmp(`${tag} atlasLayout canonical`, sha(Atlas.canonical(Atlas.atlasLayout(pw))), sha(Port.canonical(Port.atlasLayout(tw))));
  if (pw.sites.length >= 2) {
    const ids = pw.sites.map((s) => s.id);
    const pairs = [[ids[0], ids.at(-1)], [ids[1], ids[0]]];
    for (const [a, b] of pairs) {
      cmp(`${tag} queryRoute ${a}->${b}`, JSON.stringify(tryRun(() => Atlas.queryRoute(pw, a, b))), JSON.stringify(tryRun(() => Port.queryRoute(tw, a, b))));
    }
  }
}
// Error-path parity (message text)
for (const [label, f] of [
  ['validate empty seed', (A) => A.validate('')],
  ['validate unknown param', (A) => A.validate('a', { nope: 1 })],
  ['fromDescriptor bad version', (A) => A.fromDescriptor({ seed: 'a', version: 'world-v0', params: A.DEFAULTS })],
  ['renderSvg bad style', (A) => A.renderSvg(A.generateWorld('1'), 'nope')],
]) cmp(`error text: ${label}`, tryRun(() => f(Atlas)), tryRun(() => f(Port.DEFAULTS ? Port : { ...Port, DEFAULTS: undefined })));

console.log(rows.join('\n'));
console.log(`\nTOTAL match=${pass} diff=${fail}`);
process.exitCode = fail ? 1 : 0;
```

Output tail:

```
MATCH [islands fixture] queryRoute site:998->site:864
DIFF  error text: validate empty seed  proto=THROW:InvalidSeed: use 1–128 UTF-8 bytes port=THROW:InvalidSeed: use 1-128 UTF-8 bytes
MATCH error text: validate unknown param
MATCH error text: fromDescriptor bad version
MATCH error text: renderSvg bad style

TOTAL match=108 diff=1
EXIT=1
```

## Float-path table

"Safe" means the result is spec-exact under ECMAScript: IEEE `+ - * /`, `Math.sqrt`, `floor`, `ceil` and `abs` are correctly rounded and identical across engines, and Number-to-String is spec-defined. "Risk" means the spec allows the result to vary by engine.

| Location | Expression | Class |
|---|---|---|
| `random.ts` `isqrt` | BigInt Newton | Safe (integer) |
| `random.ts` `lerp` | `a+floor((b-a)*t/Q)` on integers | Safe (all values < 2^53) |
| `terrain.ts:109` mesh edge length | `isqrt((dx)**2+(dy)**2)` on integers | Safe in practice; `**` is formally implementation-approximated (finding #3) |
| `terrain.ts` `landAt` ~128-150 | float barycentric, `-1e-8` epsilon, blended elevation vs seaLevel | Safe (basic ops only); a near-threshold point is still deterministic |
| `terrain.ts` `insideRiverSegment` ~152-177 | float t and u, `1e-5` epsilon | Safe (basic ops) |
| `terrain.ts` `mouthApproach` ~223 | `abs(dx*ey-dy*ex)/plen/clen`, `>` and `>0.5` | Safe (basic ops, deterministic order) |
| `terrain.ts` `extent` ~328-332 | `ceil(isqrt(BigInt)/Q*ENVELOPE/Q)+4` | Safe |
| `terrain.ts` `shapeLand` ~362 | `floor(u*u/(rx*rx)*Q)` | Safe (basic ops) |
| `terrain.ts` `shapeElevation` ~409, 433, 437 | support divide; bay projection `t` clamp; `floor((ox²+oy²)/r²*Q)` | Safe (basic ops; magnitudes about 1e12, inside the double's exact range) |
| `sites.ts` travel cost | `Math.ceil` on integer products | Safe |
| `routes.ts` `queryRoute` | `hours=effort/4000`, `days=effort/32000` | Safe (single correctly rounded divide; JSON output is spec-defined) |
| `render.ts` `pos` and `fmt` | `/1000`, `String(floor(n*1000)/1000)` | Safe (Number-to-String is spec-exact shortest round-trip) |
| `render.ts` river ribbon | `isqrt(floor((dx²+dy²)*1e6))/1000`, width `.12+min(2.1, flow/th*.3)`, normal offsets | Safe (basic ops) |
| `render.ts` hatch | `12000/scale` | Safe |
| `render.ts` glyph size | `(84+r(33))/100` printed in `scale()` | Safe |
| `render.ts:309` glyph spacing | `(p.x-q.x)**2+(p.y-q.y)**2 < spacing²` on fractional values | **Cross-engine risk** (finding #2); affects SVG bytes only, not the world |

No `Math.sin`, `cos`, `exp`, `log`, `pow`, `hypot` or `atan2`, no `toFixed` and no locale APIs in the port. The prototype's `toFixed` and `performance.now` are in its UI script (`world-ui`), outside `world-core`.

## Phase C must not start without

1. **Task 2.6 browser evidence**: whole-world and tile digests for the fixture seeds, from at least one real browser (Chromium; ideally also Firefox/SpiderMonkey and Safari/JSC), recorded in `experiments/world-map/FINDINGS.md`. Blocked browser execution is not a pass. If the owner explicitly accepts Node-only parity instead, that acceptance must be recorded in the change's review log.
2. **An owner decision on the `**` policy** (findings #2 and #3): accept, or replace with `d*d` in both the prototype and the port with the fixtures re-verified. Decide this before fixtures become persisted contract data in Phase C, because changing it later means a version bump (`world-v2`).
3. **An owner decision on typed errors** (finding #1), so the Phase C adapters and routes branch on a `code` and not on message text.
4. Any open design items the change itself lists as Phase C prerequisites (tasks 1.8 and 1.10 in `tasks.md`) closed or explicitly deferred by the owner.

Nice to have before Phase C: findings #5 and #6 (trivial), and invariant tests for coast straightness, river run length, mouth angle and label clearance (#7).

## Rules followed

- The only repo write is this note.
- Scratchpad only for the script and its bundle.
- No build, dev server, database, model call, git write, `.env*` read or delete.
- The prototype was executed only from its `world-core` text, inside an empty vm context with no network or filesystem access.
