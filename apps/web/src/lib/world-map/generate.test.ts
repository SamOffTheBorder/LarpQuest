import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from './fixtures';
import { fromDescriptor, generateSteps, generateWorld, GENERATORS, validate } from './generate';
import { canonical, fnv, isqrt, rng } from './random';
import { landAt } from './terrain';
import { BOUNDS, DEFAULTS, type World } from './types';

const sha = (s: string): string => createHash('sha256').update(s).digest('hex');
const worlds = new Map<string, World>();
function world(seed: string, params?: unknown): World {
  const key = seed + JSON.stringify(params ?? null);
  let w = worlds.get(key);
  if (!w) {
    w = generateWorld(seed, params);
    worlds.set(key, w);
  }
  return w;
}

describe('prototype parity (committed fixtures)', () => {
  for (const f of FIXTURES) {
    it(`matches the prototype for seed ${f.seed}`, () => {
      const w = world(f.seed, f.params);
      expect(w.vertices.filter((v) => v.land).length).toBe(f.landCells);
      expect(w.rivers.length).toBe(f.rivers);
      expect(w.sites.length).toBe(f.settlements);
      expect(w.roads.length).toBe(f.roads);
      expect(sha(canonical(w))).toBe(f.canonicalSha);
    });
  }
});

describe('mesh and terrain invariants', () => {
  for (const f of FIXTURES) {
    it(`holds for seed ${f.seed}`, () => {
      const w = world(f.seed, f.params);
      expect(w.vertices.length).toBe(2665);
      expect(w.triangles.length).toBe(5120);
      expect(w.vertices.filter((v) => v.boundary).every((v) => !v.land)).toBe(true);
      // every land vertex drains to water through a strictly earlier flood order
      for (const v of w.vertices) {
        if (!v.land) continue;
        let c = v;
        let n = 0;
        while (c.land && n++ <= w.vertices.length) {
          const p = w.vertices[c.receiverId!]!;
          expect(p).toBeDefined();
          expect(p.floodOrder).toBeLessThan(c.floodOrder);
          expect(p.filledElevation).toBeLessThanOrEqual(c.filledElevation);
          c = p;
        }
        expect(n).toBeLessThanOrEqual(w.vertices.length);
      }
      expect(w.sites.length).toBeLessThanOrEqual(w.descriptor.params.settlementCount);
      expect(new Set(w.sites.map((s) => s.name)).size).toBe(w.sites.length);
      expect(w.edges.filter((e) => e.cost !== null).every((e) => w.vertices[e.a]!.land && w.vertices[e.b]!.land)).toBe(true);
    });
  }

  it('keeps river points on land', () => {
    const w = world('storyforge');
    for (const r of w.rivers) {
      // the final point is the mouth on the coast; interior points must be land
      for (const p of r.points.slice(0, -1)) expect(landAt(w, p)).toBe(true);
    }
  });

  it('keeps the land bounding-box fill below 88%', () => {
    for (const f of FIXTURES) {
      const w = world(f.seed, f.params);
      const land = w.vertices.filter((v) => v.land);
      const xs = land.map((v) => v.x);
      const ys = land.map((v) => v.y);
      const fill = ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys))) / (1024000 * 640000);
      expect(fill).toBeLessThan(0.88 + 1e-9);
    }
  });
});

describe('determinism and purity', () => {
  it('repeats byte-identically', () => {
    expect(canonical(generateWorld('repeat'))).toBe(canonical(generateWorld('repeat')));
  });

  it('is unaffected by poisoned ambient Math.random and Date', () => {
    const rand = Math.random;
    const RealDate = globalThis.Date;
    const baseline = sha(canonical(generateWorld('1')));
    try {
      Math.random = () => {
        throw new Error('ambient random');
      };
      globalThis.Date = class {
        constructor() {
          throw new Error('ambient Date');
        }
        static now(): number {
          throw new Error('ambient Date.now');
        }
      } as unknown as DateConstructor;
      expect(sha(canonical(generateWorld('1')))).toBe(baseline);
    } finally {
      Math.random = rand;
      globalThis.Date = RealDate;
    }
    expect(baseline).toBe(FIXTURES.find((f) => f.seed === '1')!.canonicalSha);
  });

  it('yields step labels and returns the same world as generateWorld', () => {
    const it2 = generateSteps('steps');
    const labels = new Set<string>();
    let r = it2.next();
    while (!r.done) {
      labels.add(r.value);
      r = it2.next();
    }
    expect(labels.size).toBeGreaterThan(3);
    expect(canonical(r.value)).toBe(canonical(generateWorld('steps')));
  });

  it('has stable primitives', () => {
    expect(fnv('storyforge')).toBe(fnv('storyforge'));
    expect(isqrt(0)).toBe(0);
    expect(isqrt(99)).toBe(9);
    expect(isqrt(100)).toBe(10);
    const a = rng('s', 'stage', 1);
    const b = rng('s', 'stage', 1);
    expect([a(1000), a(1000), a(1000)]).toEqual([b(1000), b(1000), b(1000)]);
  });
});

describe('descriptor validation and versioning', () => {
  it('fills defaults and stamps the version', () => {
    expect(validate('abc')).toEqual({ seed: 'abc', version: 'world-v1', params: DEFAULTS });
  });
  it('rejects bad seeds', () => {
    expect(() => validate('')).toThrow(expect.objectContaining({ code: 'InvalidSeed' }));
    expect(() => validate('x'.repeat(129))).toThrow(expect.objectContaining({ code: 'InvalidSeed' }));
    expect(() => validate('\ud800')).toThrow(expect.objectContaining({ code: 'InvalidSeed' }));
    expect(() => validate(5)).toThrow(expect.objectContaining({ code: 'InvalidSeed' }));
  });
  it('counts seed length in UTF-8 bytes', () => {
    expect(() => validate('雪'.repeat(42))).not.toThrow();
    expect(() => validate('雪'.repeat(43))).toThrow(expect.objectContaining({ code: 'InvalidSeed' }));
  });
  it('rejects unknown, out-of-range and non-integer params', () => {
    expect(() => validate('a', { nope: 1 })).toThrow(expect.objectContaining({ code: 'InvalidParams' }));
    for (const k of Object.keys(BOUNDS) as (keyof typeof BOUNDS)[]) {
      const [lo, hi] = BOUNDS[k];
      expect(() => validate('a', { [k]: lo - 1 })).toThrow(expect.objectContaining({ code: 'InvalidParams' }));
      expect(() => validate('a', { [k]: hi + 1 })).toThrow(expect.objectContaining({ code: 'InvalidParams' }));
      expect(() => validate('a', { [k]: lo + 0.5 })).toThrow(expect.objectContaining({ code: 'InvalidParams' }));
    }
    expect(() => validate('a', [])).toThrow(expect.objectContaining({ code: 'InvalidParams' }));
  });
  it('resolves descriptors through the registry', () => {
    const w = world('1');
    expect(canonical(fromDescriptor(w.descriptor))).toBe(canonical(w));
    expect(Object.keys(GENERATORS)).toEqual(['world-v1']);
  });
  it('rejects unsupported versions and malformed descriptors', () => {
    expect(() => fromDescriptor({ seed: 'a', version: 'world-v0', params: DEFAULTS })).toThrow(expect.objectContaining({ code: 'UnsupportedWorldVersion' }));
    expect(() => fromDescriptor({ seed: 'a', version: 'constructor', params: DEFAULTS })).toThrow(expect.objectContaining({ code: 'UnsupportedWorldVersion' }));
    expect(() => fromDescriptor(null)).toThrow(expect.objectContaining({ code: 'UnsupportedWorldVersion' }));
    expect(() => fromDescriptor({ seed: 'a', version: 'world-v1', params: DEFAULTS, extra: 1 })).toThrow(expect.objectContaining({ code: 'InvalidDescriptor' }));
  });
});
