// Hand-authored pins: strict bounded validation, exact placement and water rejection.
// Pure: no randomness, time, DOM, storage or network. A pin is never moved to make it fit.
import { BOUNDS, WorldMapError, W, type World } from './types';
import { landAt } from './terrain';

export const PIN_KINDS = ['city', 'town', 'harbor', 'island', 'mountain', 'region', 'forest', 'wetland', 'landmark'] as const;
export type PinKind = (typeof PIN_KINDS)[number];

/** Kinds that mark a landmass of their own rather than a place on the main continent. */
export const ISLAND_KINDS: ReadonlySet<PinKind> = new Set<PinKind>(['island']);

export const PIN_LIMITS = Object.freeze({
  maxPins: 256,
  maxNear: 16,
  maxNameCodepoints: 80,
  maxSourceChars: 200,
  maxPayloadBytes: 128 * 1024,
});

export interface Pin {
  id: string;
  name: string;
  /** Kilometres from the west edge. */
  x: number;
  /** Kilometres from the north edge. */
  y: number;
  kind: PinKind;
  /** Pin ids this place is stated to be near. */
  near: string[];
  /** Provenance note; never rendered. */
  source: string;
}

export interface PlacedPin {
  pin: Pin;
  /** Exact world coordinates (millionths of the sheet scale). */
  wx: number;
  wy: number;
  /** Connected land component, or null when the pin is not on land. */
  component: number | null;
}
export interface RejectedPin {
  pin: Pin;
  wx: number;
  wy: number;
  reason: 'water';
  message: string;
}
export interface PinResolution {
  placed: PlacedPin[];
  rejected: RejectedPin[];
}

const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const PIN_KEYS = ['id', 'name', 'x', 'y', 'kind', 'near', 'source'];
const REQUIRED = ['id', 'name', 'x', 'y', 'kind'];
const fail = (detail: string): never => {
  throw new WorldMapError('InvalidPins', 'InvalidPins: ' + detail);
};
// Also rejects noncharacters U+FFFE/U+FFFF, bidi embeddings/overrides U+202A-U+202E, isolates U+2066-U+2069 and lone surrogates.
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff\u202a-\u202e\u2066-\u2069]|\p{Cs}/u;

/** Validate hand-authored pins against a world width. Fails on anything out of bounds; never clamps. */
export function validatePins(raw: unknown, widthKm: number): Pin[] {
  if (!Array.isArray(raw)) return fail('pins must be an array');
  if (raw.length > PIN_LIMITS.maxPins) return fail(`at most ${PIN_LIMITS.maxPins} pins`);
  const [minW, maxW] = BOUNDS.widthKm;
  if (typeof widthKm !== 'number' || !Number.isSafeInteger(widthKm) || widthKm < minW || widthKm > maxW) {
    return fail(`widthKm must be an integer within ${minW}..${maxW}`);
  }
  const heightKm = (widthKm * 5) / 8;
  const seen = new Set<string>();
  const out: Pin[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return fail('each pin must be an object');
    const o = item as Record<string, unknown>;
    for (const k of Object.keys(o)) if (!PIN_KEYS.includes(k)) return fail('unknown field ' + k);
    for (const k of REQUIRED) if (!Object.prototype.hasOwnProperty.call(o, k)) return fail('missing field ' + k);
    const { id, name, x, y, kind } = o;
    if (typeof id !== 'string' || !ID_RE.test(id)) return fail('id must be 1-40 chars of a-z, 0-9 and hyphen');
    if (seen.has(id)) return fail('duplicate id ' + id);
    seen.add(id);
    if (typeof name !== 'string' || name.length === 0 || CONTROL.test(name) || [...name].length > PIN_LIMITS.maxNameCodepoints) {
      return fail(`name of ${id} must be 1-${PIN_LIMITS.maxNameCodepoints} codepoints without control characters`);
    }
    if (name !== name.trim()) return fail(`name of ${id} has leading or trailing whitespace`);
    if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > widthKm) return fail(`x of ${id} must be within 0..${widthKm} km`);
    if (typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > heightKm) return fail(`y of ${id} must be within 0..${heightKm} km`);
    if (typeof kind !== 'string' || !(PIN_KINDS as readonly string[]).includes(kind)) return fail(`kind of ${id} is not allowed`);
    const near = o.near === undefined ? [] : o.near;
    if (!Array.isArray(near) || near.length > PIN_LIMITS.maxNear || near.some((n) => typeof n !== 'string')) {
      return fail(`near of ${id} must be at most ${PIN_LIMITS.maxNear} ids`);
    }
    const source = o.source === undefined ? '' : o.source;
    if (typeof source !== 'string' || source.length > PIN_LIMITS.maxSourceChars || CONTROL.test(source)) {
      return fail(`source of ${id} must be at most ${PIN_LIMITS.maxSourceChars} characters`);
    }
    out.push({ id, name, x, y, kind: kind as PinKind, near: [...(near as string[])], source });
  }
  for (const p of out) {
    for (const n of p.near) {
      if (n === p.id) return fail(`${p.id} cannot be near itself`);
      if (!seen.has(n)) return fail(`${p.id} is near unknown id ${n}`);
    }
  }
  if (new TextEncoder().encode(JSON.stringify(out)).length > PIN_LIMITS.maxPayloadBytes) return fail('payload exceeds 128 KiB');
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Exact world coordinates of a pin: kilometres scaled onto the sheet, rounded to the nearest unit. */
export function pinToWorld(pin: Pick<Pin, 'x' | 'y'>, widthKm: number): { wx: number; wy: number } {
  return { wx: Math.round((pin.x * W) / widthKm), wy: Math.round((pin.y * W) / widthKm) };
}

/** Sorted so that component lookups never depend on iteration order. */
function componentMap(world: World): Map<number, number> {
  const m = new Map<number, number>();
  for (const c of world.components) for (const v of c.vertexIds) m.set(v, c.id);
  return m;
}

/**
 * Place pins exactly. A pin on water is reported in `rejected` and is never moved. Land pins record the
 * component of the nearest land vertex (squared distance, vertex id tie-break).
 */
export function resolvePins(world: World, pins: readonly Pin[]): PinResolution {
  const widthKm = world.descriptor.params.widthKm;
  const comp = componentMap(world);
  const land = world.vertices.filter((v) => v.land);
  const placed: PlacedPin[] = [];
  const rejected: RejectedPin[] = [];
  for (const pin of pins) {
    const { wx, wy } = pinToWorld(pin, widthKm);
    if (!landAt(world, { x: wx, y: wy })) {
      rejected.push({
        pin,
        wx,
        wy,
        reason: 'water',
        message: `${pin.name} (${pin.x} km, ${pin.y} km) is in water in this base; choose another base or defer mapping it`,
      });
      continue;
    }
    let best = -1;
    let bestD = Infinity;
    for (const v of land) {
      const d = (v.x - wx) * (v.x - wx) + (v.y - wy) * (v.y - wy);
      if (d < bestD || (d === bestD && v.id < best)) {
        bestD = d;
        best = v.id;
      }
    }
    placed.push({ pin, wx, wy, component: best < 0 ? null : (comp.get(best) ?? null) });
  }
  return { placed, rejected };
}
