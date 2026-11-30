// Dijkstra over the land mesh, road selection and route queries.
import { Heap, drain } from './random';
import { adjacency } from './terrain';
import { WorldMapError, type Neighbor, type RouteResult, type Steps, type World } from './types';

const neighbours = new WeakMap<World, Neighbor[][]>();
/** Neighbour table built once per world object (worlds are immutable after generation). */
function neighboursOf(world: World): Neighbor[][] {
  let a = neighbours.get(world);
  if (!a) {
    a = adjacency(world);
    neighbours.set(world, a);
  }
  return a;
}

export interface SearchResult {
  d: number[];
  prev: number[];
  pe: number[];
}

export function* search(
  world: Pick<World, 'vertices'>,
  start: number,
  discount = false,
  adj: Neighbor[][],
): Steps<SearchResult> {
  const d: number[] = world.vertices.map(() => Infinity);
  const prev: number[] = world.vertices.map(() => -1);
  const pe: number[] = world.vertices.map(() => -1);
  const heap = new Heap();
  d[start] = 0;
  heap.push(0, start);
  let tick = 0;
  while (heap.size) {
    const { cost, id } = heap.pop();
    if (cost !== d[id]) continue;
    for (const { to, edge } of adj[id]!) {
      if (edge.cost === null) continue;
      const nd = cost + (discount && edge.road ? Math.max(1, Math.floor((edge.cost * 800) / 1000)) : edge.cost);
      if (nd < d[to]! || (nd === d[to] && id < prev[to]!)) {
        const improved = nd < d[to]!;
        d[to] = nd;
        prev[to] = id;
        pe[to] = edge.id;
        if (improved) heap.push(nd, to);
      }
    }
    if (++tick % 96 === 0) yield 'routes';
  }
  return { d, prev, pe };
}

export function pathFor(result: SearchResult, end: number): { vertexIds: number[]; edgeIds: number[] } | null {
  if (!Number.isFinite(result.d[end])) return null;
  const ids: number[] = [];
  const edgeIds: number[] = [];
  let c = end;
  while (c !== -1) {
    ids.push(c);
    if (result.pe[c] !== -1) edgeIds.push(result.pe[c]!);
    c = result.prev[c]!;
  }
  return { vertexIds: ids.reverse(), edgeIds: edgeIds.reverse() };
}

/**
 * Route between two sites, using the road discount.
 * `hours` and `days` are floats in the prototype and kept so; `effortMetres` is an integer.
 */
export function queryRoute(world: World, a: string, b: string): RouteResult {
  const sa = world.sites.find((s) => s.id === a);
  const sb = world.sites.find((s) => s.id === b);
  if (!sa || !sb) throw new WorldMapError('UnknownSite');
  const r = drain(search(world, sa.vertexId, true, neighboursOf(world)));
  const path = pathFor(r, sb.vertexId);
  if (!path) return { status: 'no-land-route' };
  const lengthMetres = path.edgeIds.reduce((s, i) => s + world.edges[i]!.lengthMetres, 0);
  const effortMetres = r.d[sb.vertexId]!;
  return { status: 'ok', ...path, lengthMetres, effortMetres, hours: effortMetres / 4000, days: effortMetres / 32000 };
}

/** Minimum spanning tree over site pairs, plus a few loop roads, marking edges as road. */
export function* buildRoads(world: World, adj: Neighbor[][]): Steps<void> {
  const { sites, edges } = world;
  const pairs: { i: number; j: number; cost: number }[] = [];
  const searches: SearchResult[] = [];
  for (let i = 0; i < sites.length; i++) {
    const result = yield* search(world, sites[i]!.vertexId, false, adj);
    searches.push(result);
    for (let j = i + 1; j < sites.length; j++) {
      const c = result.d[sites[j]!.vertexId]!;
      if (Number.isFinite(c)) pairs.push({ i, j, cost: c });
    }
    yield 'route sources';
  }
  pairs.sort((a, b) => a.cost - b.cost || a.i - b.i || a.j - b.j);
  const parent = sites.map((_, i) => i);
  const root = (n: number): number => {
    let i = n;
    while (parent[i] !== i) i = parent[i]!;
    return i;
  };
  const chosen = new Set<(typeof pairs)[number]>();
  for (const pair of pairs) {
    const a = root(pair.i);
    const b = root(pair.j);
    if (a !== b) {
      parent[a] = b;
      chosen.add(pair);
    }
  }
  let loops = Math.floor(sites.length / 10);
  for (const pair of pairs) {
    if (loops && !chosen.has(pair)) {
      chosen.add(pair);
      loops--;
    }
  }
  for (const pair of chosen) {
    const path = pathFor(searches[pair.i]!, sites[pair.j]!.vertexId)!;
    for (const id of path.edgeIds) edges[id]!.road = true;
    world.roads.push({
      id: world.roads.length,
      siteA: sites[pair.i]!.id,
      siteB: sites[pair.j]!.id,
      ...path,
    });
  }
}
