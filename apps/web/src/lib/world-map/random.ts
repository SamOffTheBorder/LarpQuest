// Integer utilities, keyed RNG, noise and canonical serialisation.
// No Math.random, no Date, no locale-dependent behaviour.
import { Q, VERSION, W } from './types';

const encoder = new TextEncoder();
const TWO = BigInt(2);
const ONE = BigInt(1);

export const clamp = (n: number, a: number, b: number): number => Math.max(a, Math.min(b, n));

export const lerp = (a: number, b: number, t: number): number => a + Math.floor(((b - a) * t) / Q);

export function last<T>(a: readonly T[]): T {
  return a[a.length - 1] as T;
}

/** Floor integer square root through BigInt: exact and identical in every runtime. */
export function isqrt(n: number | bigint): number {
  const v = BigInt(n);
  if (v < TWO) return Number(v);
  let x = v;
  let y = (x + ONE) / TWO;
  while (y < x) {
    x = y;
    y = (x + v / x) / TWO;
  }
  return Number(x);
}

/** JSON with keys sorted by UTF-16 code unit order (no locale). */
export function canonical(x: unknown): string {
  if (x === null || typeof x !== 'object') return JSON.stringify(x);
  if (Array.isArray(x)) return '[' + x.map(canonical).join(',') + ']';
  const o = x as Record<string, unknown>;
  return '{' + Object.keys(o).sort().map((k) => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}';
}

/** FNV-1a over UTF-8 bytes. */
export function fnv(s: string): number {
  let h = 2166136261;
  for (const b of encoder.encode(s)) h = Math.imul(h ^ b, 16777619) >>> 0;
  return h;
}

/** Mulberry32 keyed stream; the returned function gives an integer in [0, n). */
export function rng(seed: string, stage: string, id: number | string = 0): (n: number) => number {
  let state = fnv(
    encoder.encode(seed).length + ':' + seed + '|' + VERSION + '|' + stage.length + ':' + stage + '|' + id,
  );
  return (n: number) => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) * n) / 4294967296);
  };
}

export function noise(
  seed: string,
  x: number,
  y: number,
  f: number,
  salt = 'elevation',
  cache: Map<string, number> | null = null,
): number {
  const xx = x * f;
  const yy = y * f;
  const ix = Math.floor(xx / W);
  const iy = Math.floor(yy / W);
  const tx = Math.floor(((xx % W) * Q) / W);
  const ty = Math.floor(((yy % W) * Q) / W);
  const at = (a: number, b: number): number => {
    const key = salt + ':' + f + ':' + a + ':' + b;
    if (cache && cache.has(key)) return cache.get(key) as number;
    const value = rng(seed, salt + ':' + f, a + ',' + b)(Q + 1);
    if (cache) cache.set(key, value);
    return value;
  };
  return lerp(lerp(at(ix, iy), at(ix + 1, iy), tx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), tx), ty);
}

interface HeapItem {
  cost: number;
  id: number;
}

/** Binary min-heap ordered by cost then id, so ties are deterministic. */
export class Heap {
  private a: HeapItem[] = [];

  static cmp(a: HeapItem, b: HeapItem): number {
    return a.cost - b.cost || a.id - b.id;
  }

  get size(): number {
    return this.a.length;
  }

  push(cost: number, id: number): void {
    let i = this.a.length;
    const p = { cost, id };
    this.a.push(p);
    while (i) {
      const j = (i - 1) >> 1;
      if (Heap.cmp(this.a[j] as HeapItem, p) <= 0) break;
      this.a[i] = this.a[j] as HeapItem;
      i = j;
    }
    this.a[i] = p;
  }

  pop(): HeapItem {
    const root = this.a[0] as HeapItem;
    const lastItem = this.a.pop() as HeapItem;
    if (this.a.length) {
      let i = 0;
      while (i * 2 + 1 < this.a.length) {
        let j = i * 2 + 1;
        if (j + 1 < this.a.length && Heap.cmp(this.a[j + 1] as HeapItem, this.a[j] as HeapItem) < 0) j++;
        if (Heap.cmp(lastItem, this.a[j] as HeapItem) <= 0) break;
        this.a[i] = this.a[j] as HeapItem;
        i = j;
      }
      this.a[i] = lastItem;
    }
    return root;
  }
}

/** Run a step generator to completion and return its value. */
export function drain<T>(it: Generator<string, T, undefined>): T {
  let s = it.next();
  while (!s.done) s = it.next();
  return s.value;
}
