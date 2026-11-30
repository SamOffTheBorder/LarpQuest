// Descriptor validation, the generator pipeline and the version registry.
// Pure and deterministic: no Math.random, no Date, no DOM, no locale behaviour.
import { drain } from './random';
import { buildRoads } from './routes';
import { costAndComponents, nameFor, placeSites } from './sites';
import {
  adjacency,
  applyClimate,
  buildMesh,
  flowRivers,
  makeCrossing,
  shapeElevation,
  traceCoasts,
} from './terrain';
import {
  BOUNDS,
  DEFAULTS,
  VERSION,
  type Steps,
  type World,
  WorldMapError,
  type WorldDescriptor,
  type WorldParams,
} from './types';

const has = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

export function validate(seed: unknown, params: unknown = {}): WorldDescriptor {
  if (typeof seed !== 'string') throw new WorldMapError('InvalidSeed');
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const d = seed.charCodeAt(++i);
      if (!(d >= 0xdc00 && d <= 0xdfff)) throw new WorldMapError('InvalidSeed', 'InvalidSeed: unpaired surrogate');
    } else if (c >= 0xdc00 && c <= 0xdfff) throw new WorldMapError('InvalidSeed', 'InvalidSeed: unpaired surrogate');
  }
  const bytes = new TextEncoder().encode(seed);
  if (bytes.length < 1 || bytes.length > 128) throw new WorldMapError('InvalidSeed', 'InvalidSeed: use 1–128 UTF-8 bytes');
  if (!params || Array.isArray(params) || typeof params !== 'object') throw new WorldMapError('InvalidParams');
  for (const k of Object.keys(params)) if (!has(BOUNDS, k)) throw new WorldMapError('InvalidParams', 'InvalidParams: ' + k);
  const p: Record<string, unknown> = { ...DEFAULTS, ...(params as Record<string, unknown>) };
  for (const k of Object.keys(BOUNDS) as (keyof WorldParams)[]) {
    const [a, b] = BOUNDS[k];
    const v = p[k];
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < a || v > b) throw new WorldMapError('InvalidParams', 'InvalidParams: ' + k);
  }
  return { seed, version: VERSION, params: p as unknown as WorldParams };
}

/** The full pipeline as a step generator, so callers can chunk work between yields. */
export function* generateSteps(seed: string, params: unknown = {}): Steps<World> {
  const descriptor = validate(seed, params);
  const mesh = yield* buildMesh(seed, descriptor.params);
  const world: World = {
    descriptor,
    name: nameFor(seed, 'world') + ' Reach',
    vertices: mesh.vertices,
    triangles: mesh.triangles,
    edges: mesh.edges,
    coastSegments: [],
    coasts: [],
    rivers: [],
    sites: [],
    roads: [],
    components: [],
    warnings: [],
    seaLevel: 0,
    landShape: { blobs: [], bays: [], filledInlandWaterVertices: 0 },
    riverThreshold: 0,
  };
  const adj = adjacency(world);
  const noiseCache = new Map<string, number>();
  yield* shapeElevation(world, adj, noiseCache);
  const crossing = makeCrossing(world);
  yield* traceCoasts(world, crossing);
  const rain = yield* flowRivers(world, adj, mesh.edgeMap, crossing, noiseCache);
  const riverVertices = yield* applyClimate(world, adj, rain);
  yield* placeSites(world, adj, riverVertices);
  yield* costAndComponents(world, adj);
  yield* buildRoads(world, adj);
  return world;
}

export function generateWorld(seed: string, params?: unknown): World {
  return drain(generateSteps(seed, params));
}

/** Version registry. A new algorithm gets a new key; old keys never change behaviour. */
export const GENERATORS: Readonly<Record<string, (seed: string, params: unknown) => World>> = Object.freeze({
  'world-v1': generateWorld,
});

export function fromDescriptor(d: unknown): World {
  if (!d || typeof d !== 'object' || !has(GENERATORS, String((d as { version?: unknown }).version))) {
    throw new WorldMapError('UnsupportedWorldVersion');
  }
  const desc = d as WorldDescriptor;
  if (Object.keys(desc).sort().join(',') !== 'params,seed,version') throw new WorldMapError('InvalidDescriptor');
  return GENERATORS[desc.version]!(desc.seed, desc.params);
}
