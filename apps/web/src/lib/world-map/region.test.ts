import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FIXTURES } from './fixtures';
import { generateWorld } from './generate';
import { canonical } from './random';
import { clipPolygon, clipSegment, region, tileBounds } from './region';
import { H, W, type World } from './types';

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

describe('tiles', () => {
  it('cover the world exactly', () => {
    expect(tileBounds(0)).toEqual({ x0: 0, y0: 0, x1: W / 4, y1: H / 4 });
    expect(tileBounds(15)).toEqual({ x0: (3 * W) / 4, y0: (3 * H) / 4, x1: W, y1: H });
  });
  it('rejects invalid tiles', () => {
    for (const t of [-1, 16, 1.5, NaN]) expect(() => tileBounds(t)).toThrow(expect.objectContaining({ code: 'InvalidTile' }));
  });
});

describe('clipping', () => {
  const b = { x0: 0, y0: 0, x1: 10, y1: 10 };
  it('clips a segment and drops outside ones', () => {
    expect(clipSegment({ x: -5, y: 5 }, { x: 5, y: 5 }, b)).toEqual([
      { x: 0, y: 5 },
      { x: 5, y: 5 },
    ]);
    expect(clipSegment({ x: 20, y: 20 }, { x: 30, y: 30 }, b)).toBeNull();
  });
  it('is independent of polygon winding at seams', () => {
    const tri = [
      { x: -4, y: 2, elevation: 0 },
      { x: 8, y: -3, elevation: 100 },
      { x: 6, y: 9, elevation: 50 },
    ];
    const fwd = clipPolygon(tri, b);
    const rev = clipPolygon([...tri].reverse(), b);
    const key = (ps: { x: number; y: number }[]) => ps.map((p) => p.x + ',' + p.y).sort().join('|');
    expect(key(fwd)).toBe(key(rev));
  });
});

describe('regions match the prototype', () => {
  for (const f of FIXTURES) {
    for (const t of f.tiles) {
      it(`seed ${f.seed} tile ${t.tile}`, () => {
        const r = region(world(f.seed, f.params), t.tile);
        expect(r.cells.length).toBe(t.cells);
        expect(r.overlays.coasts.length).toBe(t.coasts);
        expect(r.overlays.rivers.length).toBe(t.rivers);
        expect(r.overlays.roads.length).toBe(t.roads);
        expect(sha(canonical(r))).toBe(t.regionSha);
      });
    }
  }
  it('keeps every cell inside its tile', () => {
    const w = world('storyforge');
    const r = region(w, 5);
    for (const c of r.cells) {
      for (const p of c.points) {
        expect(p.x).toBeGreaterThanOrEqual(r.bounds.x0);
        expect(p.x).toBeLessThanOrEqual(r.bounds.x1);
        expect(p.y).toBeGreaterThanOrEqual(r.bounds.y0);
        expect(p.y).toBeLessThanOrEqual(r.bounds.y1);
      }
    }
    for (const s of r.sites) expect(s.x >= r.bounds.x0 && s.x < r.bounds.x1).toBe(true);
  });
});
