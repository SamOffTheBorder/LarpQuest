// Terrain, coasts, drainage, rivers and climate for world-v1.
// A line-for-line port of the accepted offline prototype. Arithmetic order is kept
// exactly; the few float helpers the prototype used (landAt, insideRiverSegment, the
// river mouth score) are deliberately unchanged so output stays byte-identical.
import { Heap, clamp, isqrt, last, lerp, noise, rng } from './random';
import {
  H,
  Q,
  W,
  type Bay,
  type Biome,
  type Blob,
  type CoastLine,
  type CoastPt,
  type Edge,
  type FlowPt,
  type Neighbor,
  type Pt,
  type Steps,
  type Triangle,
  type Vertex,
  type World,
  type WorldParams,
} from './types';

export function adjacency(world: Pick<World, 'vertices' | 'edges'>): Neighbor[][] {
  const a: Neighbor[][] = world.vertices.map(() => []);
  for (const e of world.edges) {
    a[e.a]!.push({ to: e.b, edge: e });
    a[e.b]!.push({ to: e.a, edge: e });
  }
  for (const ns of a) ns.sort((x, y) => x.to - y.to);
  return a;
}

/** Build the 64x40 jittered quad mesh with canonical edges. */
export function* buildMesh(
  seed: string,
  p: WorldParams,
): Steps<{ vertices: Vertex[]; triangles: Triangle[]; edges: Edge[]; edgeMap: Map<string, Edge> }> {
  const vertices: Vertex[] = [];
  const triangles: Triangle[] = [];
  const edgeMap = new Map<string, Edge>();
  const edges: Edge[] = [];
  for (let row = 0; row <= 40; row++) {
    for (let col = 0; col <= 64; col++) {
      const id = row * 65 + col;
      const boundary = !row || row === 40 || !col || col === 64;
      const r = rng(seed, 'geometry', id);
      vertices.push({
        id,
        x: col * 16000 + (boundary ? 0 : r(6401) - 3200),
        y: row * 16000 + (boundary ? 0 : r(6401) - 3200),
        boundary,
        elevation: 0,
        filledElevation: 0,
        temperature: 0,
        moisture: 0,
        biome: 'water',
        receiverId: null,
        flow: 0,
        floodOrder: -1,
        land: false,
      });
    }
    yield 'mesh';
  }
  const tri = (ids: [number, number, number]): void => {
    triangles.push({ id: triangles.length, vertexIds: ids, edgeIds: [] });
  };
  for (let row = 0; row < 40; row++) {
    for (let col = 0; col < 64; col++) {
      const a = row * 65 + col;
      const b = a + 1;
      const c = a + 65;
      const d = c + 1;
      if (rng(seed, 'diagonal', row * 64 + col)(2)) {
        tri([a, b, d]);
        tri([a, d, c]);
      } else {
        tri([a, b, c]);
        tri([b, d, c]);
      }
    }
    yield 'triangles';
  }
  // Temporary { a, b } records; ids and lengths are filled in once sorted.
  const raw = new Map<string, { a: number; b: number }>();
  for (const t of triangles) {
    for (let i = 0; i < 3; i++) {
      const x = t.vertexIds[i]!;
      const y = t.vertexIds[(i + 1) % 3]!;
      const a = Math.min(x, y);
      const b = Math.max(x, y);
      raw.set(a + ':' + b, { a, b });
    }
    if (t.id % 256 === 0) yield 'edges';
  }
  const ordered = [...raw.values()].sort((x, y) => x.a - y.a || x.b - y.b);
  for (const o of ordered) {
    const va = vertices[o.a]!;
    const vb = vertices[o.b]!;
    const e: Edge = {
      a: o.a,
      b: o.b,
      id: edges.length,
      lengthMetres: Math.max(
        1,
        Math.floor((isqrt((va.x - vb.x) * (va.x - vb.x) + (va.y - vb.y) * (va.y - vb.y)) * p.widthKm * 1000) / W),
      ),
      cost: null,
      road: false,
    };
    edges.push(e);
    edgeMap.set(e.a + ':' + e.b, e);
    if (e.id % 128 === 0) yield 'lengths';
  }
  for (const t of triangles) {
    for (let i = 0; i < 3; i++) {
      const a = t.vertexIds[i]!;
      const b = t.vertexIds[(i + 1) % 3]!;
      t.edgeIds.push(edgeMap.get(Math.min(a, b) + ':' + Math.max(a, b))!.id);
    }
  }
  return { vertices, triangles, edges, edgeMap };
}

export function landAt(world: World, p: Pt): boolean {
  const col = Math.floor(p.x / 16000);
  const row = Math.floor(p.y / 16000);
  for (let y = Math.max(0, row - 1); y <= Math.min(39, row + 1); y++) {
    for (let x = Math.max(0, col - 1); x <= Math.min(63, col + 1); x++) {
      for (let half = 0; half < 2; half++) {
        const [a, b, c] = world.triangles[(y * 64 + x) * 2 + half]!.vertexIds.map((i) => world.vertices[i]!) as [
          Vertex,
          Vertex,
          Vertex,
        ];
        const den = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
        const u = ((b.y - c.y) * (p.x - c.x) + (c.x - b.x) * (p.y - c.y)) / den;
        const v = ((c.y - a.y) * (p.x - c.x) + (a.x - c.x) * (p.y - c.y)) / den;
        const w = 1 - u - v;
        if (u >= -1e-8 && v >= -1e-8 && w >= -1e-8) {
          return u * a.elevation + v * b.elevation + w * c.elevation > world.seaLevel;
        }
      }
    }
  }
  return false;
}

function insideRiverSegment(world: World, a: Pt, b: Pt): boolean {
  if (![250000, 500000, 750000].every((t) => landAt(world, { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }))) {
    return false;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const c of world.coastSegments) {
    const [p, q] = c.points;
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    if (
      Math.max(a.x, b.x) < Math.min(p.x, q.x) ||
      Math.min(a.x, b.x) > Math.max(p.x, q.x) ||
      Math.max(a.y, b.y) < Math.min(p.y, q.y) ||
      Math.min(a.y, b.y) > Math.max(p.y, q.y)
    ) {
      continue;
    }
    const den = dx * ey - dy * ex;
    if (!den) continue;
    const t = ((p.x - a.x) * ey - (p.y - a.y) * ex) / den;
    const u = ((p.x - a.x) * dy - (p.y - a.y) * dx) / den;
    if (t > 1e-5 && t < 1 - 1e-5 && u >= 0 && u <= 1) return false;
  }
  return true;
}

function* mouthApproach(world: World, points: FlowPt[]): Steps<FlowPt[]> {
  const oldEnd = last(points);
  const start = points[points.length - 2]!;
  const near = world.coastSegments.filter((c) => c.points.some((p) => p.x === oldEnd.x && p.y === oldEnd.y));
  const endpoints: FlowPt[] = [
    oldEnd,
    ...near.flatMap((c) => c.points).map((p) => ({ ...p, flow: oldEnd.flow })),
  ];
  let best: { p: FlowPt; end: FlowPt; score: number } | null = null;
  for (const end of endpoints) {
    const shores = world.coastSegments.filter((c) => c.points.some((p) => p.x === end.x && p.y === end.y));
    const normals: Pt[] = [];
    for (const c of shores) {
      const [a, b] = c.points;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = isqrt(dx * dx + dy * dy) || 1;
      let nx = -dy;
      let ny = dx;
      if (nx * (c.water.x - end.x) + ny * (c.water.y - end.y) > 0) {
        nx = -nx;
        ny = -ny;
      }
      normals.push({ x: Math.floor((nx * Q) / len), y: Math.floor((ny * Q) / len) });
    }
    normals.unshift(normals.reduce((n, p) => ({ x: n.x + p.x, y: n.y + p.y }), { x: 0, y: 0 }));
    for (const n of normals) {
      for (const amount of [3500, 2000, 1000]) {
        const len = isqrt(n.x * n.x + n.y * n.y) || 1;
        const p: FlowPt = {
          x: end.x + Math.floor((n.x * amount) / len),
          y: end.y + Math.floor((n.y * amount) / len),
          flow: oldEnd.flow,
        };
        if (!landAt(world, p) || !insideRiverSegment(world, start, p) || !insideRiverSegment(world, p, end)) continue;
        const dx = end.x - p.x;
        const dy = end.y - p.y;
        const plen = isqrt(dx * dx + dy * dy) || 1;
        const score = Math.min(
          ...shores.map((c) => {
            const [a, b] = c.points;
            const ex = b.x - a.x;
            const ey = b.y - a.y;
            const clen = isqrt(ex * ex + ey * ey) || 1;
            return Math.abs(dx * ey - dy * ex) / plen / clen;
          }),
        );
        if (!best || score > best.score) best = { p, end, score };
      }
    }
    yield 'river mouth';
    if (best && (best as { score: number }).score > 0.5) break;
  }
  const chosen = best as { p: FlowPt; end: FlowPt; score: number } | null;
  return chosen ? [...points.slice(0, -1), chosen.p, chosen.end] : points;
}

function* meanderRiver(world: World, ids: number[], points: FlowPt[]): Steps<FlowPt[]> {
  const out: FlowPt[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = isqrt(dx * dx + dy * dy) || 1;
    const r = rng(world.descriptor.seed, 'river-bend', ids[Math.min(i - 1, ids.length - 2)]!);
    const bend = (700 + r(1401)) * (r(2) ? 1 : -1);
    for (const t of [333333, 666667]) {
      const sign = t < Q / 2 ? 1 : -1;
      const offset = i === points.length - 1 ? 0 : bend * sign;
      const p: FlowPt = {
        x: lerp(a.x, b.x, t) + Math.floor((-dy * offset) / len),
        y: lerp(a.y, b.y, t) + Math.floor((dx * offset) / len),
        flow: lerp(a.flow, b.flow, t),
      };
      // Offsets have increasing projection along the receiver edge. Reject shore-crossing bends.
      if (landAt(world, p) && insideRiverSegment(world, last(out), p) && insideRiverSegment(world, p, b)) out.push(p);
    }
    out.push(b);
    yield 'river bend';
  }
  return out;
}

// Safe corner cutting keeps source/mouth endpoints and never shortcuts across sea.
function* smoothRiver(points: FlowPt[], world: World): Steps<FlowPt[]> {
  let ps = points;
  for (let pass = 0; pass < 2; pass++) {
    const out: FlowPt[] = [ps[0]!];
    for (let i = 1; i < ps.length; i++) {
      const a = ps[i - 1]!;
      const b = ps[i]!;
      for (const t of [250000, 750000]) {
        const p: FlowPt = { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), flow: lerp(a.flow, b.flow, t) };
        if (!landAt(world, p)) continue;
        if (!insideRiverSegment(world, last(out), p)) {
          if (t > 250000) continue;
          out.push(a);
        }
        out.push(p);
      }
      if (i % 8 === 0) yield 'river smoothing';
    }
    out.push(last(ps));
    ps = out;
  }
  return ps;
}

export function joinCoasts(segments: World['coastSegments']): CoastLine[] {
  const ends = new Map<string, number[]>();
  const used = new Set<number>();
  const lines: CoastLine[] = [];
  for (const s of segments) {
    for (const p of s.points) {
      if (!ends.has(p.key)) ends.set(p.key, []);
      ends.get(p.key)!.push(s.id);
    }
  }
  for (const s of segments) {
    if (used.has(s.id)) continue;
    const line: CoastPt[] = [...s.points];
    used.add(s.id);
    for (let side = 0; side < 2; side++) {
      if (side) line.reverse();
      for (;;) {
        const k = last(line).key;
        const next = ends.get(k)!.find((id) => !used.has(id));
        if (next === undefined) break;
        used.add(next);
        const p = segments[next]!.points;
        line.push(p[p[0].key === k ? 1 : 0]);
      }
    }
    lines.push({ id: lines.length, points: line.map(({ x, y }) => ({ x, y })) });
  }
  return lines;
}

const DIRECTIONS: readonly (readonly [number, number])[] = [
  [Q, 0],
  [923880, 382683],
  [707107, 707107],
  [923880, -382683],
  [707107, -707107],
  [0, Q],
];
const ENVELOPE = 1400000;

function extent(rx: number, ux: number, ry: number, uy: number): number {
  const a = BigInt(rx) * BigInt(ux);
  const b = BigInt(ry) * BigInt(uy);
  return Math.ceil(((isqrt(a * a + b * b) / Q) * ENVELOPE) / Q) + 4;
}

/** Seeded ellipse landmasses and bay cuts. Ellipse support stays inside the sheet by construction. */
export function shapeLand(seed: string): { blobs: Blob[]; bays: Bay[] } {
  const shapeRng = rng(seed, 'land-shape');
  const blobs: Blob[] = [];
  const addBlob = (small: boolean): void => {
    const [ux, uy] = DIRECTIONS[shapeRng(DIRECTIONS.length)]!;
    let rx = small ? 45000 + shapeRng(48001) : 300000 + shapeRng(190001);
    let ry = small ? 28000 + shapeRng(32001) : 175000 + shapeRng(95001);
    let ex = extent(rx, ux, ry, uy);
    let ey = extent(rx, uy, ry, ux);
    const fit = Math.min(Q, Math.floor(((W / 2 - 64000) * Q) / ex), Math.floor(((H / 2 - 64000) * Q) / ey));
    rx = Math.floor((rx * fit) / Q);
    ry = Math.floor((ry * fit) / Q);
    ex = extent(rx, ux, ry, uy);
    ey = extent(rx, uy, ry, ux);
    let x = 64000 + ex + shapeRng(W - 128000 - 2 * ex + 1);
    let y = 64000 + ey + shapeRng(H - 128000 - 2 * ey + 1);
    if (small) {
      let best = -1;
      for (let trial = 0; trial < 24; trial++) {
        const cx = 64000 + ex + shapeRng(W - 128000 - 2 * ex + 1);
        const cy = 64000 + ey + shapeRng(H - 128000 - 2 * ey + 1);
        let separation = 4 * Q;
        for (const b of blobs) {
          const u = Math.floor(((cx - b.x) * b.ux + (cy - b.y) * b.uy) / Q);
          const z = Math.floor((-(cx - b.x) * b.uy + (cy - b.y) * b.ux) / Q);
          separation = Math.min(
            separation,
            Math.floor((u * u) / (b.rx * b.rx) * Q) + Math.floor((z * z) / (b.ry * b.ry) * Q),
          );
        }
        if (separation > best) {
          best = separation;
          x = cx;
          y = cy;
        }
      }
    }
    blobs.push({ x, y, rx, ry, ux, uy, small });
  };
  const mainlandCount = 3 + shapeRng(4);
  const islandCount = shapeRng(5) + 1;
  for (let i = 0; i < mainlandCount; i++) addBlob(false);
  for (let i = 0; i < islandCount; i++) addBlob(true);
  const bays: Bay[] = [];
  for (let i = 0, n = 2 + shapeRng(4); i < n; i++) {
    const b = blobs[shapeRng(mainlandCount)]!;
    const dir = shapeRng(4);
    const sx = dir % 2 ? 1 : -1;
    const sy = dir < 2 ? 1 : -1;
    const x = b.x + Math.floor((sx * b.rx * (35 + shapeRng(26))) / 100);
    const y = b.y + Math.floor((sy * b.ry * (30 + shapeRng(31))) / 100);
    bays.push({ x, y, ex: x + sx * W, ey: y + sy * H, radius: 18000 + shapeRng(22001) });
  }
  return { blobs, bays };
}

/** Elevation field, sea threshold and ocean-connected water. Fills enclosed pockets. */
export function* shapeElevation(
  world: World,
  adj: Neighbor[][],
  noiseCache: Map<string, number>,
): Steps<void> {
  const seed = world.descriptor.seed;
  const p = world.descriptor.params;
  const vertices = world.vertices;
  const { blobs, bays } = shapeLand(seed);
  world.landShape = { blobs, bays, filledInlandWaterVertices: 0 };
  for (const v of vertices) {
    let support = -4 * Q;
    for (const b of blobs) {
      const dx = v.x - b.x;
      const dy = v.y - b.y;
      const u = Math.floor((dx * b.ux + dy * b.uy) / Q);
      const z = Math.floor((-dx * b.uy + dy * b.ux) / Q);
      const d = Math.floor((u * u) / (b.rx * b.rx) * Q) + Math.floor((z * z) / (b.ry * b.ry) * Q);
      support = Math.max(support, Q - d);
    }
    let sum = 0;
    for (const [f, w] of [
      [2, 16],
      [4, 8],
      [8, 4],
      [16, 2],
      [32, 1],
    ] as const) {
      sum += noise(seed, v.x, v.y, f, 'elevation', noiseCache) * w;
    }
    const warpX = Math.floor((noise(seed, v.x, v.y, 3, 'warp-x', noiseCache) - Q / 2) / 6);
    const warpY = Math.floor((noise(seed, v.x, v.y, 3, 'warp-y', noiseCache) - Q / 2) / 6);
    const wx = clamp(v.x + warpX, 0, W);
    const wy = clamp(v.y + warpY, 0, H);
    const broad = noise(seed, wx, wy, 4, 'coast', noiseCache) - Q / 2;
    const detail = noise(seed, wx, wy, 12, 'coast', noiseCache) - Q / 2;
    const crenel = noise(seed, wx, wy, 48, 'coast', noiseCache) - Q / 2;
    let field = support + Math.floor((broad * 80) / 100) + Math.floor((detail * 65) / 100) + Math.floor((crenel * 45) / 100);
    for (const bay of bays) {
      const dx = bay.ex - bay.x;
      const dy = bay.ey - bay.y;
      const t = clamp(((v.x - bay.x) * dx + (v.y - bay.y) * dy) / (dx * dx + dy * dy), 0, 1);
      const ox = v.x - bay.x - dx * t;
      const oy = v.y - bay.y - dy * t;
      const radius = bay.radius + Math.floor((detail * bay.radius) / Q / 2);
      const erosion = Math.max(0, Q - Math.floor((ox * ox + oy * oy) / (radius * radius) * Q));
      field -= erosion * 3;
    }
    // Maximum noise gain is .95Q; field is negative beyond radius sqrt(1.95) < 1.4.
    // Thus even the lowest supported sea threshold cannot reach the frame.
    v.elevation = field <= 0 ? -Q : field + Math.floor(sum / 31 / 4);
    if (v.boundary) v.elevation = -Q;
    if (v.id % 48 === 0) yield 'elevation';
  }
  const ranked = vertices
    .filter((v) => v.elevation > -Q)
    .sort((a, b) => a.elevation - b.elevation || a.id - b.id);
  const sea = ranked[Math.floor(((1000 - p.landPermille) * ranked.length) / 1000)]!.elevation;
  world.seaLevel = sea;
  for (const v of vertices) v.land = v.elevation > sea;
  // Water is ocean-connected. Fill enclosed noisy pockets instead of inventing undrained lakes.
  const ocean = new Set(vertices.filter((v) => v.boundary).map((v) => v.id));
  const waterQueue = [...ocean];
  for (let i = 0; i < waterQueue.length; i++) {
    for (const { to } of adj[waterQueue[i]!]!) {
      if (!vertices[to]!.land && !ocean.has(to)) {
        ocean.add(to);
        waterQueue.push(to);
      }
    }
  }
  let filled = 0;
  for (const v of vertices) {
    if (!v.land && !ocean.has(v.id)) {
      v.land = true;
      v.elevation = sea + 1;
      filled++;
    }
  }
  world.landShape.filledInlandWaterVertices = filled;
}

/** Shared sea-level edge crossing, cached per edge. */
export function makeCrossing(world: World): (e: Edge) => CoastPt {
  const intersections = new Map<number, CoastPt>();
  return (e) => {
    let hit = intersections.get(e.id);
    if (!hit) {
      const a = world.vertices[e.a]!;
      const b = world.vertices[e.b]!;
      const t = Math.floor(((world.seaLevel - a.elevation) * Q) / (b.elevation - a.elevation));
      hit = {
        x: lerp(a.x, b.x, t),
        y: lerp(a.y, b.y, t),
        key: a.elevation === world.seaLevel ? 'v:' + a.id : b.elevation === world.seaLevel ? 'v:' + b.id : 'e:' + e.id,
      };
      intersections.set(e.id, hit);
    }
    return hit;
  };
}

export function* traceCoasts(world: World, crossing: (e: Edge) => CoastPt): Steps<void> {
  for (const t of world.triangles) {
    const crossed = t.edgeIds.map((i) => world.edges[i]!).filter((e) => world.vertices[e.a]!.land !== world.vertices[e.b]!.land);
    if (crossed.length === 2) {
      const pts = crossed.map(crossing) as [CoastPt, CoastPt];
      if (pts[0].x !== pts[1].x || pts[0].y !== pts[1].y) {
        const water = world.vertices[t.vertexIds.find((i) => !world.vertices[i]!.land)!]!;
        world.coastSegments.push({ id: world.coastSegments.length, points: pts, water: { x: water.x, y: water.y } });
      }
    }
    if (t.id % 256 === 0) yield 'coasts';
  }
  world.coasts = joinCoasts(world.coastSegments);
  yield 'coast chains';
}

/** Priority-flood drainage, rainfall accumulation and rivers. Returns per-vertex rain noise. */
export function* flowRivers(
  world: World,
  adj: Neighbor[][],
  edgeMap: Map<string, Edge>,
  crossing: (e: Edge) => CoastPt,
  noiseCache: Map<string, number>,
): Steps<number[]> {
  const seed = world.descriptor.seed;
  const vertices = world.vertices;
  const heap = new Heap();
  const visited = new Set<number>();
  const flood: number[] = [];
  for (const v of vertices.filter((w) => !w.land).sort((a, b) => a.elevation - b.elevation || a.id - b.id)) {
    visited.add(v.id);
    v.filledElevation = v.elevation;
    heap.push(v.elevation, v.id);
    v.floodOrder = flood.length;
    flood.push(v.id);
  }
  let ticks = 0;
  while (heap.size) {
    const { id } = heap.pop();
    const v = vertices[id]!;
    for (const { to } of adj[id]!) {
      if (!visited.has(to)) {
        const n = vertices[to]!;
        visited.add(to);
        n.filledElevation = Math.max(n.elevation, v.filledElevation);
        n.receiverId = id;
        n.floodOrder = flood.length;
        flood.push(to);
        heap.push(n.filledElevation, to);
      }
    }
    if (++ticks % 96 === 0) yield 'drainage';
  }
  let rainfall = 0;
  const rain: number[] = [];
  for (const v of vertices) {
    rain[v.id] = noise(seed, v.x, v.y, 8, 'rain', noiseCache);
    v.flow = v.land ? 100 + Math.floor(rain[v.id]! / 10000) : 0;
    rainfall += v.flow;
    if (v.id % 96 === 0) yield 'rainfall';
  }
  for (let i = flood.length - 1; i >= 0; i--) {
    const v = vertices[flood[i]!]!;
    if (v.land && v.receiverId !== null) vertices[v.receiverId]!.flow += v.flow;
  }
  const riverThreshold = Math.max(500, Math.floor(rainfall / 100));
  world.riverThreshold = riverThreshold;
  const wet = new Set(vertices.filter((v) => v.land && v.receiverId !== null && v.flow >= riverThreshold).map((v) => v.id));
  const downstream = new Set([...wet].map((id) => vertices[id]!.receiverId));
  for (const id of [...wet].sort((a, b) => a - b)) {
    if (downstream.has(id)) continue;
    const ids = [id];
    const points: FlowPt[] = [];
    let v = vertices[id]!;
    points.push({ x: v.x, y: v.y, flow: 0 });
    while (v.land) {
      const n = vertices[v.receiverId!]!;
      const e = edgeMap.get(Math.min(v.id, n.id) + ':' + Math.max(v.id, n.id))!;
      const end: Pt & { key?: string } = n.land ? n : crossing(e);
      points.push({ x: end.x, y: end.y, flow: v.flow });
      ids.push(n.id);
      v = n;
    }
    const shaped = yield* mouthApproach(world, points);
    const bent = yield* meanderRiver(world, ids, shaped);
    const smoothed = yield* smoothRiver(bent, world);
    world.rivers.push({
      id: world.rivers.length,
      vertexIds: ids,
      flow: vertices[ids[ids.length - 2]!]!.flow,
      mouth: { ...last(shaped) },
      points: smoothed,
    });
    yield 'river paths';
  }
  return rain;
}

/**
 * Biome table: ordered predicate list, first match wins. This is data, not genre
 * logic; every world uses the same table.
 */
export function* applyClimate(world: World, adj: Neighbor[][], rain: number[]): Steps<Set<number>> {
  const { vertices } = world;
  const p = world.descriptor.params;
  const sea = world.seaLevel;
  const hops = vertices.map(() => 12);
  const queue: number[] = [];
  const riverVertices = new Set(world.rivers.flatMap((r) => r.vertexIds));
  for (const v of vertices) {
    if (!v.land || riverVertices.has(v.id)) {
      hops[v.id] = 0;
      queue.push(v.id);
    }
  }
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    if (hops[id]! >= 12) continue;
    for (const { to } of adj[id]!) {
      if (hops[to]! > hops[id]! + 1) {
        hops[to] = hops[id]! + 1;
        queue.push(to);
      }
    }
  }
  const landRanks = vertices.filter((v) => v.land).sort((a, b) => b.elevation - a.elevation || a.id - b.id);
  const mountains = new Set(
    landRanks.slice(0, Math.floor((landRanks.length * p.mountainPermille) / 1000)).map((v) => v.id),
  );
  const BIOMES: readonly (readonly [Biome, (v: Vertex) => boolean])[] = [
    ['water', (v) => !v.land],
    ['snow', (v) => v.temperature < 180000],
    ['alpine', (v) => mountains.has(v.id)],
    ['tundra', (v) => v.temperature < 350000],
    ['desert', (v) => v.moisture < 250000],
    ['forest', (v) => v.moisture >= 600000],
    ['grassland', () => true],
  ];
  for (const v of vertices) {
    v.temperature = clamp(
      Q - Math.floor((Math.abs(2 * v.y - H) * Q) / H) - Math.floor((Math.max(0, v.elevation - sea) * 3) / 5),
      0,
      Q,
    );
    v.moisture = clamp(700000 - 50000 * hops[v.id]! + Math.floor((rain[v.id]! - 500000) / 2), 0, Q);
    v.biome = BIOMES.find(([, test]) => test(v))![0];
  }
  yield 'climate';
  return riverVertices;
}
