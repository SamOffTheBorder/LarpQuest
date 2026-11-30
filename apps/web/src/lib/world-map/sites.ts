// Settlement placement, names, travel costs and land components.
import { rng } from './random';
import { FACTORS, NAMES } from './styles';
import { WorldMapError, type Neighbor, type Site, type Steps, type World } from './types';

export function nameFor(seed: string, id: number | string, attempt = 0): string {
  const r = rng(seed, 'names:' + attempt, id);
  return NAMES.starts[r(NAMES.starts.length)]! + NAMES.middles[r(NAMES.middles.length)]! + NAMES.ends[r(NAMES.ends.length)]!;
}

export function uniqueNames(sites: Site[], seed: string): void {
  const used = new Set<string>();
  const stems = new Map<string, number>();
  for (const site of [...sites].sort((a, b) => a.vertexId - b.vertexId)) {
    let best: { name: string; start: string; end: string; penalty: number } | null = null;
    for (let attempt = 0; attempt < 256; attempt++) {
      const r = rng(seed, 'names:' + attempt, site.vertexId);
      const start = NAMES.starts[r(NAMES.starts.length)]!;
      const mid = NAMES.middles[r(NAMES.middles.length)]!;
      const end = NAMES.ends[r(NAMES.ends.length)]!;
      const name = start + mid + end;
      if (used.has(name)) continue;
      const penalty = (stems.get(start) || 0) * 3 + (stems.get(end) || 0) * 2;
      if (!best || penalty < best.penalty) best = { name, start, end, penalty };
      if (!penalty) break;
    }
    if (!best) throw new WorldMapError('NameCapacity');
    site.name = best.name;
    used.add(best.name);
    for (const stem of [best.start, best.end]) stems.set(stem, (stems.get(stem) || 0) + 1);
  }
}

/** Score land vertices, pick sites with a three-hop exclusion, name and rank them. */
export function* placeSites(world: World, adj: Neighbor[][], riverVertices: Set<number>): Steps<void> {
  const seed = world.descriptor.seed;
  const p = world.descriptor.params;
  const { vertices } = world;
  const sea = world.seaLevel;
  const candidates = vertices
    .filter((v) => v.land && !['snow', 'alpine'].includes(v.biome) && adj[v.id]!.every(({ to }) => vertices[to]!.land))
    .map((v) => ({
      v,
      score:
        4 * v.moisture +
        200000 * (adj[v.id]!.some(({ to }) => riverVertices.has(to)) ? 1 : 0) -
        2 * Math.max(0, v.elevation - sea) +
        rng(seed, 'sites', v.id)(100000),
    }))
    .sort((a, b) => b.score - a.score || a.v.id - b.v.id);
  const excluded = new Set<number>();
  for (const { v } of candidates) {
    if (world.sites.length >= p.settlementCount) break;
    if (excluded.has(v.id)) continue;
    world.sites.push({ id: 'site:' + v.id, vertexId: v.id, x: v.x, y: v.y, name: '', source: 'generated', rank: 1 });
    const q: [number, number][] = [[v.id, 0]];
    const seen = new Set([v.id]);
    for (let i = 0; i < q.length; i++) {
      const [id, d] = q[i]!;
      excluded.add(id);
      if (d === 3) continue;
      for (const { to } of adj[id]!) {
        if (!seen.has(to)) {
          seen.add(to);
          q.push([to, d + 1]);
        }
      }
    }
    yield 'settlements';
  }
  world.sites.sort((a, b) => a.vertexId - b.vertexId);
  uniqueNames(world.sites, seed);
  const importance = [...world.sites].sort(
    (a, b) => vertices[b.vertexId]!.moisture - vertices[a.vertexId]!.moisture || a.vertexId - b.vertexId,
  );
  importance.forEach((s, i) => {
    s.rank = i === 0 ? 3 : i < Math.max(2, Math.floor(importance.length / 4)) ? 2 : 1;
  });
  if (world.sites.length < p.settlementCount) world.warnings.push('insufficient-sites');
}

/** Edge travel cost (land to land only), then connected land components over costed edges. */
export function* costAndComponents(world: World, adj: Neighbor[][]): Steps<void> {
  const { vertices, edges } = world;
  for (const e of edges) {
    const a = vertices[e.a]!;
    const b = vertices[e.b]!;
    if (a.land && b.land) {
      e.cost = Math.ceil(
        (e.lengthMetres *
          (Math.max(FACTORS[a.biome]!, FACTORS[b.biome]!) + Math.min(2000, Math.floor(Math.abs(a.elevation - b.elevation) / 100)))) /
          1000,
      );
    }
  }
  const component = vertices.map(() => -1);
  for (const v of vertices) {
    if (!v.land || component[v.id] !== -1) continue;
    const id = world.components.length;
    const q = [v.id];
    component[v.id] = id;
    for (let i = 0; i < q.length; i++) {
      for (const { to, edge } of adj[q[i]!]!) {
        if (edge.cost !== null && component[to] === -1) {
          component[to] = id;
          q.push(to);
        }
      }
    }
    world.components.push({ id, vertexIds: q.sort((a, b) => a - b) });
  }
  yield 'components';
}
