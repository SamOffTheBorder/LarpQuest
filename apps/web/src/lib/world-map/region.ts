// 4x4 regional refinement: each tile subdivides every touched triangle 4x4 and clips
// cells and overlays to the tile bounds. Pure integer arithmetic, same as the prototype.
import { clamp, drain, last, lerp } from './random';
import {
  H,
  Q,
  W,
  type Biome,
  type Bounds,
  type CellPoint,
  type FlowPt,
  type Pt,
  type Region,
  type RegionCell,
  type Steps,
  type Triangle,
  type World,
  WorldMapError,
} from './types';

type Axis = 'x' | 'y';
type Field = 'x' | 'y' | 'elevation' | 'temperature' | 'moisture';
const FIELDS: readonly Field[] = ['x', 'y', 'elevation', 'temperature', 'moisture'];
const CLIPS = (b: Bounds): readonly (readonly [Axis, number, boolean])[] => [
  ['x', b.x0, true],
  ['x', b.x1, false],
  ['y', b.y0, true],
  ['y', b.y1, false],
];

type Sample = Pt & { elevation?: number; temperature?: number; moisture?: number };

/** Canonical endpoint order makes clipping independent of polygon winding. */
function cutPoint<T extends Sample>(a0: T, b0: T, axis: Axis, value: number): CellPoint {
  let a = a0;
  let b = b0;
  if (a[axis] > b[axis]) [a, b] = [b, a];
  const n: CellPoint = { x: 0, y: 0 };
  const den = b[axis] - a[axis];
  for (const field of FIELDS) {
    const av = a[field];
    const bv = b[field];
    if (av !== undefined && bv !== undefined && Number.isFinite(av) && Number.isFinite(bv)) {
      n[field] = av + Math.floor(((bv - av) * (value - a[axis])) / den);
    }
  }
  n[axis] = value;
  return n;
}

export function clipPolygon<T extends Sample>(poly: readonly T[], b: Bounds): CellPoint[] {
  let out: Sample[] = [...poly];
  for (const [axis, value, greater] of CLIPS(b)) {
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[i]!;
      const c = input[(i + 1) % input.length]!;
      const ai = greater ? a[axis] >= value : a[axis] <= value;
      const ci = greater ? c[axis] >= value : c[axis] <= value;
      if (ai) out.push(a);
      if (ai !== ci) out.push(cutPoint(a, c, axis, value));
    }
  }
  return out as CellPoint[];
}

export function clipSegment(a: Pt, c: Pt, b: Bounds): [Pt, Pt] | null {
  let p: Pt = { x: a.x, y: a.y };
  let q: Pt = { x: c.x, y: c.y };
  for (const [axis, value, greater] of CLIPS(b)) {
    const ai = greater ? p[axis] >= value : p[axis] <= value;
    const ci = greater ? q[axis] >= value : q[axis] <= value;
    if (!ai && !ci) return null;
    if (ai !== ci) {
      const n = cutPoint(p, q, axis, value);
      if (!ai) p = n;
      else q = n;
    }
  }
  return [p, q];
}

export function tileBounds(tile: number): Bounds {
  if (!Number.isInteger(tile) || tile < 0 || tile > 15) throw new WorldMapError('InvalidTile');
  return {
    x0: ((tile % 4) * W) / 4,
    y0: (Math.floor(tile / 4) * H) / 4,
    x1: ((tile % 4 + 1) * W) / 4,
    y1: ((Math.floor(tile / 4) + 1) * H) / 4,
  };
}

export function triangleBiome(world: World, t: Triangle): Biome {
  return world.vertices[Math.min(...t.vertexIds)]!.biome;
}

export function* regionSteps(world: World, tile: number): Steps<Region> {
  const bounds = tileBounds(tile);
  const cells: RegionCell[] = [];
  const points = new Map<number, boolean>();
  for (const t of world.triangles) {
    const vs = t.vertexIds.map((i) => world.vertices[i]!);
    if (clipPolygon(vs, bounds).length >= 3) {
      for (const id of t.vertexIds) points.set(id, true);
    }
    if (t.id % 64 === 0) yield 'region bounds';
  }
  const halo = world.triangles.filter((t) => t.vertexIds.some((i) => points.has(i)));
  for (const t of halo) {
    const vs = t.vertexIds.map((i) => world.vertices[i]!);
    const at = (i: number, j: number): CellPoint & { key: string; weights: number[] } => {
      const weights = [4 - i - j, i, j];
      const terms = t.vertexIds
        .map((id, k) => [id, weights[k]!] as const)
        .filter(([, w]) => w)
        .sort((a, b) => a[0] - b[0]);
      const divisor = terms.every(([, w]) => w % 4 === 0) ? 4 : terms.every(([, w]) => w % 2 === 0) ? 2 : 1;
      const key = terms.map(([id, w]) => id + ':' + w / divisor).join('|');
      const out: CellPoint & { key: string; weights: number[] } = { x: 0, y: 0, key, weights };
      for (const field of FIELDS) {
        out[field] = Math.floor(vs.reduce((sum, v, k) => sum + v[field] * weights[k]!, 0) / 4);
      }
      return out;
    };
    let sub = 0;
    const add = (poly: (CellPoint & { weights: number[] })[]): void => {
      const id = t.id + ':' + sub++;
      const clipped = clipPolygon(poly, bounds);
      if (
        clipped.length >= 3 &&
        Math.abs(
          clipped.reduce((s, p, i) => {
            const q = clipped[(i + 1) % clipped.length]!;
            return s + p.x * q.y - q.x * p.y;
          }, 0),
        ) > 0
      ) {
        const biome = vs
          .map((v, k) => ({ v, weight: poly.reduce((n, p) => n + p.weights[k]!, 0) }))
          .sort((a, b) => b.weight - a.weight || a.v.id - b.v.id)[0]!.v.biome;
        cells.push({ id, parentId: t.id, biome, points: clipped });
      }
    };
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4 - i; j++) {
        add([at(i, j), at(i + 1, j), at(i, j + 1)]);
        if (i + j < 3) add([at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
      }
    }
    if (t.id % 16 === 0) yield 'refinement';
  }
  const overlays: Region['overlays'] = { coasts: [], rivers: [], roads: [] };
  for (const s of world.coastSegments) {
    const pts = clipSegment(s.points[0], s.points[1], bounds);
    if (pts) overlays.coasts.push({ id: s.id, points: pts, water: s.water });
  }
  for (const river of world.rivers) {
    let run: FlowPt[] = [];
    let part = 0;
    const flush = (): void => {
      if (run.length > 1) overlays.rivers.push({ ...river, id: river.id + ':' + part++, points: run });
      run = [];
    };
    for (let i = 1; i < river.points.length; i++) {
      const a = river.points[i - 1]!;
      const b = river.points[i]!;
      const cutPts = clipSegment(a, b, bounds);
      if (!cutPts) {
        flush();
        continue;
      }
      // Preserve downstream width by interpolating the clipped segment's flow.
      const cut: FlowPt[] = cutPts.map((p) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const den = dx * dx + dy * dy;
        return {
          ...p,
          flow: lerp(a.flow, b.flow, den ? clamp(Math.floor((((p.x - a.x) * dx + (p.y - a.y) * dy) * Q) / den), 0, Q) : 0),
        };
      });
      if (run.length && (last(run).x !== cut[0]!.x || last(run).y !== cut[0]!.y)) flush();
      if (!run.length) run.push(cut[0]!);
      run.push(cut[1]!);
    }
    flush();
  }
  for (const r of world.roads) {
    for (let i = 1; i < r.vertexIds.length; i++) {
      const pts = clipSegment(world.vertices[r.vertexIds[i - 1]!]!, world.vertices[r.vertexIds[i]!]!, bounds);
      if (pts) overlays.roads.push({ id: r.id + ':' + i, points: pts });
    }
  }
  return {
    tile,
    bounds,
    cells,
    overlays,
    sites: world.sites.filter((s) => s.x >= bounds.x0 && s.x < bounds.x1 && s.y >= bounds.y0 && s.y < bounds.y1),
  };
}

export function region(world: World, tile: number): Region {
  return drain(regionSteps(world, tile));
}
