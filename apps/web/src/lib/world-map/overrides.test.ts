import { describe, expect, it } from 'vitest';
import { fitSeeds, scoreFit } from './fit';
import { generateWorld } from './generate';
import { PIN_LIMITS, pinToWorld, resolvePins, validatePins, type Pin } from './overrides';
import { renderPins, renderSvg, renderSvgWithPins } from './render';
import { WorldMapError, W, type World } from './types';

const WIDTH = 1000;
const base = (over: Record<string, unknown> = {}) => ({ id: 'a', name: 'Test Town', x: 100, y: 100, kind: 'town', near: [], source: 'invented', ...over });
const code = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return e instanceof WorldMapError ? e.code : 'other';
  }
  return undefined;
};

const worlds = new Map<string, World>();
function world(seed: string): World {
  let w = worlds.get(seed);
  if (!w) {
    w = generateWorld(seed, { settlementCount: 0 });
    worlds.set(seed, w);
  }
  return w;
}
/** A land point and a water point of a world, in km, found by scanning the sheet. */
function probe(w: World): { land: { x: number; y: number }; water: { x: number; y: number } } {
  const v = w.vertices.find((q) => q.land)!;
  const land = { x: (v.x * WIDTH) / W, y: (v.y * WIDTH) / W };
  const lands = resolvePins(w, validatePins([base({ id: 'l', x: land.x, y: land.y })], WIDTH));
  expect(lands.placed.length).toBe(1);
  let water: { x: number; y: number } | undefined;
  for (let gx = 5; gx < WIDTH && !water; gx += 40) {
    for (let gy = 5; gy < 620 && !water; gy += 40) {
      const r = resolvePins(w, validatePins([base({ id: 'w', x: gx, y: gy })], WIDTH));
      if (r.rejected.length === 1) water = { x: gx, y: gy };
    }
  }
  return { land, water: water! };
}

describe('pin validation', () => {
  it('accepts a valid set and sorts by id', () => {
    const pins = validatePins([base({ id: 'b' }), base({ id: 'a' })], WIDTH);
    expect(pins.map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('rejects unknown fields, missing fields and bad kinds', () => {
    expect(code(() => validatePins([base({ extra: 1 })], WIDTH))).toBe('InvalidPins');
    const { name: _n, ...noName } = base();
    expect(code(() => validatePins([noName], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ kind: 'castle' })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins({}, WIDTH))).toBe('InvalidPins');
  });
  it('bounds the number of pins', () => {
    const many = Array.from({ length: PIN_LIMITS.maxPins + 1 }, (_, i) => base({ id: 'p' + i }));
    expect(code(() => validatePins(many, WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins(many.slice(0, PIN_LIMITS.maxPins), WIDTH))).toBeUndefined();
  });
  it('bounds names, controls and whitespace', () => {
    expect(code(() => validatePins([base({ name: '' })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ name: 'x'.repeat(81) })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ name: 'x'.repeat(80) })], WIDTH))).toBeUndefined();
    expect(code(() => validatePins([base({ name: 'a' + String.fromCharCode(0) + 'b' })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ name: ' padded' })], WIDTH))).toBe('InvalidPins');
  });
  it('rejects invisible, bidi and malformed characters in names', () => {
    const bad = ['\ufffe', '\uffff', '\u202a', '\u202b', '\u202c', '\u202d', '\u202e', '\u2066', '\u2067', '\u2068', '\u2069', '\uD800', '\uDFFF'];
    for (const ch of bad) {
      expect(code(() => validatePins([base({ name: 'a' + ch + 'b' })], WIDTH))).toBe('InvalidPins');
    }
    expect(code(() => validatePins([base({ name: 'Caf\u00e9 \u{1F3F0}' })], WIDTH))).toBeUndefined();
  });
  it('rejects a widthKm that is not a safe integer inside the bounds', () => {
    const pins = [base({ x: 50, y: 50 })];
    for (const w of [undefined, NaN, Infinity, 99, 10001, 1000.5, Number.MAX_SAFE_INTEGER + 1]) {
      expect(code(() => validatePins(pins, w as unknown as number))).toBe('InvalidPins');
    }
    expect(code(() => validatePins(pins, 100))).toBeUndefined();
    expect(code(() => validatePins(pins, 10000))).toBeUndefined();
  });
  it('bounds coordinates and never clamps', () => {
    expect(code(() => validatePins([base({ x: -1 })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ x: WIDTH + 1 })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ y: 626 })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ x: NaN })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ x: '5' })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ x: WIDTH, y: 625 })], WIDTH))).toBeUndefined();
  });
  it('checks ids, duplicates and near references', () => {
    expect(code(() => validatePins([base({ id: 'Bad Id' })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base(), base()], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ near: ['a'] })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ near: ['zzz'] })], WIDTH))).toBe('InvalidPins');
    expect(code(() => validatePins([base({ near: Array.from({ length: 17 }, (_, i) => 'n' + i) })], WIDTH))).toBe('InvalidPins');
  });
  it('bounds the source note and the payload', () => {
    expect(code(() => validatePins([base({ source: 's'.repeat(201) })], WIDTH))).toBe('InvalidPins');
    const big = Array.from({ length: 256 }, (_, i) => base({ id: 'p' + i, name: String.fromCharCode(0x4e00).repeat(80), source: String.fromCharCode(0x4e00).repeat(200) }));
    expect(code(() => validatePins(big, WIDTH))).toBe('InvalidPins');
  });
});

describe('pin placement', () => {
  const w = world('pins-1');
  const { land, water } = probe(w);
  it('places exactly and never moves a pin', () => {
    const pins = validatePins([base({ id: 'l', x: land.x, y: land.y })], WIDTH);
    const r = resolvePins(w, pins);
    expect(r.rejected).toEqual([]);
    expect(r.placed[0]!.pin.x).toBe(land.x);
    expect({ wx: r.placed[0]!.wx, wy: r.placed[0]!.wy }).toEqual(pinToWorld(pins[0]!, WIDTH));
    expect(r.placed[0]!.component).not.toBeNull();
  });
  it('reports water pins and does not move them', () => {
    const pins = validatePins([base({ id: 'w', x: water.x, y: water.y })], WIDTH);
    const r = resolvePins(w, pins);
    expect(r.placed).toEqual([]);
    expect(r.rejected).toHaveLength(1);
    expect(r.rejected[0]!.reason).toBe('water');
    expect(r.rejected[0]!.pin.x).toBe(water.x);
  });
  it('is deterministic', () => {
    const pins = validatePins([base({ id: 'l', x: land.x, y: land.y }), base({ id: 'w', x: water.x, y: water.y })], WIDTH);
    expect(JSON.stringify(resolvePins(w, pins))).toBe(JSON.stringify(resolvePins(w, pins)));
  });
});

describe('pin rendering', () => {
  const w = world('pins-1');
  const { land, water } = probe(w);
  it('draws labels for placed pins and a marker for rejected ones', () => {
    const pins = validatePins([base({ id: 'l', name: 'Lanternfall', x: land.x, y: land.y }), base({ id: 'w', name: 'Sunkenmere', x: water.x, y: water.y })], WIDTH);
    const frag = renderPins(w, resolvePins(w, pins));
    expect(frag).toContain('id="pins"');
    expect(frag).toContain('Lanternfall');
    expect(frag).toContain('pin-rejected');
    expect(frag).toContain('Sunkenmere');
  });
  it('escapes hostile names', () => {
    const pins = validatePins([base({ id: 'l', name: '<script>alert(1)</script> & "q"', x: land.x, y: land.y })], WIDTH);
    const svg = renderSvgWithPins(w, resolvePins(w, pins));
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;');
    expect(svg.trimEnd().endsWith('</svg>')).toBe(true);
  });
  it('leaves the base render untouched and is byte stable', () => {
    const pins = validatePins([base({ id: 'l', x: land.x, y: land.y })], WIDTH);
    const a = renderSvgWithPins(w, resolvePins(w, pins));
    const b = renderSvgWithPins(w, resolvePins(w, pins));
    expect(a).toBe(b);
    expect(a.startsWith(renderSvg(w).slice(0, 200))).toBe(true);
  });
});

describe('seed fit', () => {
  const w = world('pins-1');
  const { land, water } = probe(w);
  const pins: Pin[] = validatePins(
    [
      base({ id: 'm1', x: land.x, y: land.y }),
      base({ id: 'm2', x: land.x + 5, y: land.y, near: ['m1'] }),
      base({ id: 'is', kind: 'island', x: water.x, y: water.y }),
      base({ id: 'isl', kind: 'island', x: land.x, y: land.y }),
    ],
    WIDTH,
  );
  it('scores deterministically with a breakdown', () => {
    const a = scoreFit(w, pins);
    const b = scoreFit(w, pins);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.score).toBeGreaterThanOrEqual(0);
    expect(a.score).toBeLessThanOrEqual(1000);
    // m1, m2 and isl on land; island pin 'is' in water. 'isl' sits on the main continent (m1's landmass), so it
    // fails the island rule: 3 of 4 land, 0 of 2 island, 1 of 1 near. Inverting `component !== main` makes islandOk 1.
    expect(a.breakdown).toEqual({ landOk: 3, landTotal: 4, islandOk: 0, islandTotal: 2, nearOk: 1, nearTotal: 1 });
    // got = 3*3 + 2*0 + 1*1 = 10; max = 3*4 + 2*2 + 1*1 = 17; floor(10000 / 17) = 588.
    expect(a.score).toBe(588);
  });
  it('picks the same best seed every time and prefers earlier on ties', () => {
    const seeds = ['pins-1', 'pins-2', 'pins-3', 'pins-4'];
    const r1 = fitSeeds(pins, seeds, { settlementCount: 0 }, [{}]);
    const r2 = fitSeeds(pins, seeds, { settlementCount: 0 }, [{}]);
    expect(r1.seed).toBe(r2.seed);
    expect(r1.score).toBe(r2.score);
    expect(seeds).toContain(r1.seed);
  });
  it('prefers the earliest of two different seeds with equal score', () => {
    const a = fitSeeds([], ['pins-3', 'pins-1'], { settlementCount: 0 }, [{}]);
    const b = fitSeeds([], ['pins-1', 'pins-3'], { settlementCount: 0 }, [{}]);
    expect(a.score).toBe(1000);
    expect(b.score).toBe(1000);
    expect(a.seed).toBe('pins-3');
    expect(b.seed).toBe('pins-1');
  });
  it('bounds the candidate list', () => {
    expect(code(() => fitSeeds(pins, [], {}, [{}]))).toBe('InvalidSeedList');
    const many = Array.from({ length: 257 }, (_, i) => 's' + i);
    expect(code(() => fitSeeds(pins, many, {}, [{}]))).toBe('InvalidSeedList');
  });
});
