import { describe, expect, it } from 'vitest';
import { FIXTURES } from './fixtures';
import { generateWorld } from './generate';
import { overlaps, renderSvg, type Box } from './render';
import type { World } from './types';

// Direct property tests for the round 3 design invariants, ported from experiments/world-map/check-round3.mjs.
// Test-side measurement uses Math.hypot and Math.asin; the generator itself does not, so none of this
// affects determinism. Each limit is the one the design states.

interface P {
  x: number;
  y: number;
}
const dist = (a: P, b: P): number => Math.hypot(b.x - a.x, b.y - a.y);

function simplify(ps: P[], epsilon: number): P[] {
  if (ps.length < 3) return ps;
  const a = ps[0]!;
  const b = ps[ps.length - 1]!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const den = dx * dx + dy * dy;
  let max = 0;
  let at = 0;
  for (let i = 1; i < ps.length - 1; i++) {
    const p = ps[i]!;
    const t = den ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / den)) : 0;
    const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (d > max) {
      max = d;
      at = i;
    }
  }
  return max <= epsilon
    ? [a, b]
    : [...simplify(ps.slice(0, at + 1), epsilon).slice(0, -1), ...simplify(ps.slice(at), epsilon)];
}

function straightRun(ps: P[]): number {
  const closed = dist(ps[0]!, ps[ps.length - 1]!) < 2;
  let cut = 1;
  for (let i = 2; i < ps.length - 1; i++) if (dist(ps[0]!, ps[i]!) > dist(ps[0]!, ps[cut]!)) cut = i;
  const simple = closed
    ? [...simplify(ps.slice(0, cut + 1), 2500).slice(0, -1), ...simplify(ps.slice(cut), 2500)]
    : simplify(ps, 2500);
  const segments = simple.slice(1).map((p, i) => {
    const a = simple[i]!;
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const axis = Math.abs(dy) <= Math.abs(dx) * 0.2126 ? 'x' : Math.abs(dx) <= Math.abs(dy) * 0.2126 ? 'y' : null; // 12 degrees
    return { axis, sign: axis === 'x' ? Math.sign(dx) : Math.sign(dy), length: dist(a, p) };
  });
  let longest = 0;
  let run = 0;
  let previous = '';
  for (const part of closed ? [...segments, ...segments] : segments) {
    const key = part.axis ? part.axis + part.sign : '';
    run = key ? (key === previous ? run : 0) + part.length : 0;
    longest = Math.max(longest, run);
    previous = key;
  }
  return longest;
}

interface Near {
  distance: number;
  dx: number;
  dy: number;
}
function nearestCoast(w: World, p: P): Near {
  let best: Near = { distance: Infinity, dx: 0, dy: 0 };
  for (const c of w.coastSegments) {
    const [a, b] = c.points;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const den = dx * dx + dy * dy;
    const t = den ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / den)) : 0;
    const d = Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
    if (d < best.distance) best = { distance: d, dx, dy };
  }
  return best;
}

function riverMetrics(w: World) {
  let longestStraight = 0;
  let longestAlongCoast = 0;
  let minMouthAngle = 90;
  for (const river of w.rivers) {
    const ps = simplify(river.points, 300);
    let straight = 0;
    let alongCoast = 0;
    let axis: { dx: number; dy: number; len: number } | null = null;
    for (let i = 1; i < ps.length; i++) {
      const a = ps[i - 1]!;
      const b = ps[i]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = dist(a, b);
      if (!len) continue;
      const cross: number = axis ? Math.abs(dx * axis.dy - dy * axis.dx) / (len * axis.len) : 1;
      if (axis && cross <= 0.1392 && dx * axis.dx + dy * axis.dy > 0) straight += len; // 8 degrees
      else {
        straight = len;
        axis = { dx, dy, len };
      }
      longestStraight = Math.max(longestStraight, straight);
      const coast = nearestCoast(w, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      const clen = Math.hypot(coast.dx, coast.dy);
      const tangent = clen ? Math.abs(dx * coast.dy - dy * coast.dx) / (len * clen) : 1;
      alongCoast = coast.distance < 8000 && tangent < 0.4226 ? alongCoast + len : 0; // 25 degrees
      longestAlongCoast = Math.max(longestAlongCoast, alongCoast);
    }
    const end = river.points[river.points.length - 1]!;
    const before = river.points[river.points.length - 5] ?? river.points[0]!;
    const coast = nearestCoast(w, end);
    const dx = end.x - before.x;
    const dy = end.y - before.y;
    const sine = Math.abs(dx * coast.dy - dy * coast.dx) / (Math.hypot(dx, dy) * Math.hypot(coast.dx, coast.dy));
    minMouthAngle = Math.min(minMouthAngle, (Math.asin(Math.min(1, sine)) * 180) / Math.PI);
  }
  return { longestStraight, longestAlongCoast, minMouthAngle };
}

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

describe('round 3 invariants (fixture seeds)', () => {
  for (const f of FIXTURES) {
    const tag = `seed ${f.seed}`;

    it(`keeps every coast line's straight axis-aligned run at or below 10% of the map width, ${tag}`, () => {
      const w = world(f.seed, f.params);
      for (const c of w.coasts) expect(straightRun(c.points) / 1024000).toBeLessThanOrEqual(0.1);
    });

    it(`keeps river runs and shore-hugging runs within the design limits, ${tag}`, () => {
      const r = riverMetrics(world(f.seed, f.params));
      expect(r.longestStraight).toBeLessThanOrEqual(64000); // four cells
      expect(r.longestAlongCoast).toBeLessThanOrEqual(48000); // three cells
    });

    it(`meets rivers to the coast at no less than 15 degrees, ${tag}`, () => {
      expect(riverMetrics(world(f.seed, f.params)).minMouthAngle).toBeGreaterThanOrEqual(15);
    });

    it(`keeps label boxes six units clear of every mountain glyph, ${tag}`, () => {
      const svg = renderSvg(world(f.seed, f.params));
      const m = svg.match(/<metadata id="atlas-layout">([\s\S]*?)<\/metadata>/);
      expect(m).not.toBeNull();
      const payload = m![1]!
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
      const layout = JSON.parse(payload) as { labels: Box[]; glyphs: Box[] };
      const expanded = layout.labels.map((b) => ({ ...b, x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 }));
      expect(layout.glyphs.every((g) => !expanded.some((b) => overlaps(g, b)))).toBe(true);
    });

    it(`drains all water to the ocean, ${tag}`, () => {
      const w = world(f.seed, f.params);
      const adj: number[][] = w.vertices.map(() => []);
      for (const e of w.edges) {
        adj[e.a]!.push(e.b);
        adj[e.b]!.push(e.a);
      }
      const ocean = new Set(w.vertices.filter((v) => v.boundary).map((v) => v.id));
      const queue = [...ocean];
      for (let i = 0; i < queue.length; i++)
        for (const id of adj[queue[i]!]!) if (!w.vertices[id]!.land && !ocean.has(id)) {
          ocean.add(id);
          queue.push(id);
        }
      expect(w.vertices.every((v) => v.land || ocean.has(v.id))).toBe(true);
    });
  }
});
