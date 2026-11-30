import { describe, expect, it } from 'vitest';
import { FIXTURES } from './fixtures';
import { generateWorld } from './generate';
import { queryRoute } from './routes';
import type { World } from './types';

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

describe('roads', () => {
  for (const f of FIXTURES) {
    it(`connect sites over costed land edges for seed ${f.seed}`, () => {
      const w = world(f.seed, f.params);
      for (const r of w.roads) {
        const a = w.sites.find((s) => s.id === r.siteA)!;
        const b = w.sites.find((s) => s.id === r.siteB)!;
        expect(r.vertexIds[0]).toBe(a.vertexId);
        expect(r.vertexIds[r.vertexIds.length - 1]).toBe(b.vertexId);
        expect(r.edgeIds.every((i) => w.edges[i]!.cost !== null && w.edges[i]!.road)).toBe(true);
      }
      // each land component with sites is spanned: roads >= sites - components with sites
      const comp = new Map<number, number>();
      for (const c of w.components) for (const v of c.vertexIds) comp.set(v, c.id);
      const withSites = new Set(w.sites.map((s) => comp.get(s.vertexId)));
      expect(w.roads.length).toBeGreaterThanOrEqual(Math.max(0, w.sites.length - withSites.size));
    });
  }
});

describe('islands and scale', () => {
  it('leaves islands unreachable over land', () => {
    const w = world('islands');
    const bySite = new Map<number, string[]>();
    for (const s of w.sites) {
      const c = w.components.find((k) => k.vertexIds.includes(s.vertexId))!;
      bySite.set(c.id, [...(bySite.get(c.id) ?? []), s.id]);
    }
    const groups = [...bySite.values()];
    if (groups.length > 1) {
      expect(queryRoute(w, groups[0]![0]!, groups[1]![0]!).status).toBe('no-land-route');
    }
    if (groups[0]!.length > 1) {
      expect(queryRoute(w, groups[0]![0]!, groups[0]![1]!).status).toBe('ok');
    }
  });

  it('scales travel time with width: metres grow with widthKm', () => {
    const small = world('storyforge', { widthKm: 500 });
    const big = world('storyforge', { widthKm: 2000 });
    const a = queryRoute(small, small.sites[0]!.id, small.sites[1]!.id);
    const b = queryRoute(big, big.sites[0]!.id, big.sites[1]!.id);
    if (a.status === 'ok' && b.status === 'ok') {
      expect(b.lengthMetres).toBeGreaterThan(a.lengthMetres);
    }
  });
});

describe('queryRoute', () => {
  it('matches the prototype route fixtures', () => {
    for (const f of FIXTURES) {
      if (!f.route) continue;
      const w = world(f.seed, f.params);
      const q = queryRoute(w, f.route.from, f.route.to);
      expect(q.status).toBe(f.route.status);
      if (q.status === 'ok') {
        expect(q.lengthMetres).toBe(f.route.lengthMetres);
        expect(q.effortMetres).toBe(f.route.effortMetres);
        expect(q.edgeIds.length).toBe(f.route.edges);
        expect(q.hours).toBe(q.effortMetres / 4000);
        expect(q.days).toBe(q.effortMetres / 32000);
      }
    }
  });
  it('gives identical results on repeat queries (per-world neighbour cache) and for a fresh world', () => {
    const w = world('storyforge');
    const ids = w.sites.map((s) => s.id);
    const first = queryRoute(w, ids[0]!, ids[ids.length - 1]!);
    const again = queryRoute(w, ids[0]!, ids[ids.length - 1]!);
    const reverse = queryRoute(w, ids[ids.length - 1]!, ids[0]!);
    const fresh = queryRoute(generateWorld('storyforge'), ids[0]!, ids[ids.length - 1]!);
    expect(again).toEqual(first);
    expect(fresh).toEqual(first);
    expect(reverse.status).toBe(first.status);
    expect(queryRoute(w, ids[0]!, ids[ids.length - 1]!)).toEqual(first);
  });
  it('throws on unknown sites', () => {
    expect(() => queryRoute(world('1'), 'site:x', 'site:y')).toThrow(expect.objectContaining({ code: 'UnknownSite' }));
  });
});
