// Parity check: the prototype's world-core (experiments/world-map/index.html) versus the TypeScript port in
// src/lib/world-map, plus the port versus the committed fixtures. Run from apps/web:
//   node scripts/world-map-parity.mjs
// Prints a pass/fail table and exits 1 on any mismatch. Not wired into package.json.
//
// Isolation: the prototype runs in a fresh node:vm context holding only TextEncoder (no require, process, fs,
// fetch or DOM) with Math.random and Date poisoned. The port is bundled in memory with the repo's own esbuild
// and imported from a data: URL, so nothing is written, nothing is installed and no network is used.
// Reads only: the prototype html and the port sources.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const here = new URL('.', import.meta.url);
const protoUrl = new URL('../../../experiments/world-map/index.html', here);
const portDir = new URL('../src/lib/world-map/', here);
const sha = (s) => createHash('sha256').update(s).digest('hex');

// 1. Prototype in an empty, poisoned context.
const html = readFileSync(protoUrl, 'utf8');
const m = html.match(/<script id="world-core">([\s\S]*?)<\/script>/);
if (!m) throw new Error('world-core script not found');
const ctx = vm.createContext({ TextEncoder, Math: Object.create(Math) });
vm.runInContext(
  `Math.random=()=>{throw new Error('ambient random')};
   Date=function(){throw new Error('ambient Date')}; Date.now=()=>{throw new Error('ambient Date.now')};`,
  ctx,
);
const Atlas = vm.runInContext(m[1] + '\n;Atlas', ctx, { timeout: 120000 });

// 2. Port bundled in memory.
const req = createRequire(new URL('../package.json', here));
const esbuild = req('esbuild');
const p = (f) => new URL(f, portDir).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const built = esbuild.buildSync({
  stdin: {
    contents: ['generate', 'random', 'routes', 'region', 'render', 'fixtures']
      .map((f) => `export * from ${JSON.stringify(p(f + '.ts'))};`)
      .join('\n'),
    resolveDir: p('.'),
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  write: false,
  outfile: 'bundle.mjs',
  logLevel: 'error',
});
const Port = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

// 3. Cases: every fixture descriptor, plus descriptors that are not in the fixtures.
const cases = [
  ...Port.FIXTURES.map((f) => ({ seed: f.seed, params: f.params, fixture: f })),
  { seed: 'review-alpha' },
  { seed: 'zz-9' },
  { seed: 'Ünïcøde map ☂' },
  { seed: 'review-params', params: { landPermille: 750, mountainPermille: 0, settlementCount: 64, widthKm: 100 } },
  { seed: 'review-sparse', params: { landPermille: 200, mountainPermille: 500, settlementCount: 3, widthKm: 10000 } },
];
const TILES = [0, 5, 10, 15];
let pass = 0;
let fail = 0;
const rows = [];
function cmp(label, a, b) {
  const ok = a === b;
  if (ok) pass++;
  else fail++;
  rows.push(`${ok ? 'PASS' : 'FAIL'}  ${label}${ok ? '' : `   expected=${String(a).slice(0, 70)} got=${String(b).slice(0, 70)}`}`);
}
const tryRun = (f) => {
  try {
    return f();
  } catch (e) {
    return 'THROW:' + e.message;
  }
};

for (const c of cases) {
  const tag = `[${c.seed}${c.params ? ' +params' : ''}${c.fixture ? ' fx' : ''}]`;
  const pw = Atlas.generateWorld(c.seed, c.params);
  const tw = Port.generateWorld(c.seed, c.params);
  const protoSha = sha(Atlas.canonical(pw));
  cmp(`${tag} world canonical sha256`, protoSha, sha(Port.canonical(tw)));
  cmp(
    `${tag} counts land/rivers/sites/roads`,
    [pw.vertices.filter((v) => v.land).length, pw.rivers.length, pw.sites.length, pw.roads.length].join('/'),
    [tw.vertices.filter((v) => v.land).length, tw.rivers.length, tw.sites.length, tw.roads.length].join('/'),
  );
  const ps = Atlas.renderSvg(pw);
  cmp(`${tag} whole-world SVG (${ps.length} chars)`, sha(ps), sha(Port.renderSvg(tw)));
  cmp(`${tag} port renderer on prototype world`, sha(ps), sha(Port.renderSvg(JSON.parse(JSON.stringify(pw)))));
  for (const t of TILES) {
    cmp(`${tag} tile ${t} region`, sha(Atlas.canonical(Atlas.region(pw, t))), sha(Port.canonical(Port.region(tw, t))));
    cmp(`${tag} tile ${t} SVG`, sha(Atlas.renderSvg(pw, 'parchment-v1', t)), sha(Port.renderSvg(tw, 'parchment-v1', t)));
  }
  cmp(`${tag} atlasLayout`, sha(Atlas.canonical(Atlas.atlasLayout(pw))), sha(Port.canonical(Port.atlasLayout(tw))));
  if (pw.sites.length >= 2) {
    const ids = pw.sites.map((s) => s.id);
    for (const [a, b] of [
      [ids[0], ids[ids.length - 1]],
      [ids[1], ids[0]],
    ]) {
      cmp(
        `${tag} queryRoute ${a}->${b}`,
        JSON.stringify(tryRun(() => Atlas.queryRoute(pw, a, b))),
        JSON.stringify(tryRun(() => Port.queryRoute(tw, a, b))),
      );
    }
  }
  if (c.fixture) {
    cmp(`${tag} port vs committed canonicalSha`, c.fixture.canonicalSha, sha(Port.canonical(tw)));
    cmp(`${tag} port vs committed svgSha`, c.fixture.svgSha, sha(Port.renderSvg(tw)));
  }
}

for (const [label, f] of [
  ['validate empty seed', (A) => A.validate('')],
  ['validate unknown param', (A) => A.validate('a', { nope: 1 })],
  ['fromDescriptor bad version', (A) => A.fromDescriptor({ seed: 'a', version: 'world-v0', params: A.DEFAULTS })],
  ['renderSvg bad style', (A) => A.renderSvg(A.generateWorld('1'), 'nope')],
]) {
  cmp(`error text: ${label}`, tryRun(() => f(Atlas)), tryRun(() => f({ ...Port, DEFAULTS: Atlas.DEFAULTS })));
}

console.log(rows.join('\n'));
console.log(`\nTOTAL pass=${pass} fail=${fail}`);
process.exitCode = fail ? 1 : 0;
