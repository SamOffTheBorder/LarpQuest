// Campaign map: fit a generated base to a hand-authored pins file and write map.svg and map-descriptor.json.
//   node scripts/world-map-campaign.mjs <pins.json> <output-folder> [seedCount]
// The pins file is { "widthKm": number, "pins": [...] } (see overrides.ts for the pin rules).
// Deterministic: the same pins file produces byte-identical output. No network, no model calls, no new
// dependencies. The library is bundled in memory with the repo's own esbuild, as world-map-parity.mjs does.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const [pinsArg, outArg, countArg] = process.argv.slice(2);
if (!pinsArg || !outArg) {
  console.error('usage: node scripts/world-map-campaign.mjs <pins.json> <output-folder> [seedCount]');
  process.exit(2);
}
const seedCount = countArg === undefined ? 64 : Number(countArg);
if (!Number.isInteger(seedCount) || seedCount < 1 || seedCount > 85) {
  console.error('seedCount must be an integer from 1 to 85 (three parameter variants, 256 candidates at most)');
  process.exit(2);
}

const here = new URL('.', import.meta.url);
const portDir = new URL('../src/lib/world-map/', here);
const p = (f) => new URL(f, portDir).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const req = createRequire(new URL('../package.json', here));
const esbuild = req('esbuild');
const built = esbuild.buildSync({
  stdin: {
    contents: ['generate', 'overrides', 'fit', 'render']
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
const lib = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));

const sha = (s) => createHash('sha256').update(s).digest('hex');
const input = JSON.parse(readFileSync(resolve(pinsArg), 'utf8'));
const widthKm = input.widthKm;
const pins = lib.validatePins(input.pins, widthKm);

const seeds = Array.from({ length: seedCount }, (_, i) => `hxh-${i + 1}`);
const variants = [450, 550, 650].map((landPermille) => ({ landPermille }));
const best = lib.fitSeeds(pins, seeds, { widthKm, settlementCount: 0 }, variants);

const world = lib.generateWorld(best.seed, best.params);
const resolution = lib.resolvePins(world, pins);
const svg = lib.renderSvgWithPins(world, resolution) + '\n';

const descriptor = {
  title: input.title ?? null,
  note: 'Generated approximation. Not canon terrain. Pin positions are placeholders from relative descriptions.',
  seed: best.seed,
  params: best.params,
  score: best.score,
  breakdown: best.breakdown,
  candidates: seeds.length * variants.length,
  placed: resolution.placed.map((q) => ({ id: q.pin.id, name: q.pin.name, kind: q.pin.kind, x: q.pin.x, y: q.pin.y, component: q.component })),
  rejected: resolution.rejected.map((q) => ({ id: q.pin.id, name: q.pin.name, kind: q.pin.kind, x: q.pin.x, y: q.pin.y, reason: q.reason })),
  svgSha256: sha(svg),
};

const out = resolve(outArg);
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'map.svg'), svg, 'utf8');
writeFileSync(resolve(out, 'map-descriptor.json'), JSON.stringify(descriptor, null, 1) + '\n', 'utf8');
console.log(`seed=${best.seed} landPermille=${best.params.landPermille} score=${best.score}`);
console.log(`placed=${resolution.placed.length} rejected=${resolution.rejected.length}`);
console.log(`map.svg sha256=${descriptor.svgSha256}`);
