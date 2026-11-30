// Seed fit: score how well a generated base suits a set of pins. Pure and deterministic.
// Scoring weights are data, not branches. Pin positions are fixed; only the base varies.
import { generateWorld } from './generate';
import { ISLAND_KINDS, resolvePins, type Pin, type PinResolution } from './overrides';
import { WorldMapError, type World, type WorldParams } from './types';

export const FIT_LIMITS = Object.freeze({ maxCandidates: 256 });
/** Points per satisfied check. */
export const FIT_WEIGHTS = Object.freeze({ land: 3, island: 2, near: 1 });

export interface FitBreakdown {
  landOk: number;
  landTotal: number;
  islandOk: number;
  islandTotal: number;
  nearOk: number;
  nearTotal: number;
}
export interface FitResult {
  seed: string;
  params: Partial<WorldParams>;
  /** 0..1000, integer. */
  score: number;
  breakdown: FitBreakdown;
  resolution: PinResolution;
}

/**
 * Checks: each pin on land; each island pin on a landmass that holds no mainland pin of the main continent
 * (the component with the most non-island pins, lowest id on ties); each stated near pair on one landmass,
 * or one side an island pin (a sea crossing is allowed for islands).
 */
export function scoreFit(world: World, pins: readonly Pin[]): { score: number; breakdown: FitBreakdown; resolution: PinResolution } {
  const resolution = resolvePins(world, pins);
  const byId = new Map(resolution.placed.map((p) => [p.pin.id, p]));
  const isIsland = (p: Pin): boolean => ISLAND_KINDS.has(p.kind);
  const counts = new Map<number, number>();
  for (const p of resolution.placed) {
    if (!isIsland(p.pin) && p.component !== null) counts.set(p.component, (counts.get(p.component) ?? 0) + 1);
  }
  let main: number | null = null;
  let mainN = 0;
  for (const [c, n] of [...counts].sort((a, b) => a[0] - b[0])) {
    if (n > mainN) {
      main = c;
      mainN = n;
    }
  }
  const b: FitBreakdown = { landOk: 0, landTotal: pins.length, islandOk: 0, islandTotal: 0, nearOk: 0, nearTotal: 0 };
  b.landOk = resolution.placed.length;
  for (const p of resolution.placed) {
    if (!isIsland(p.pin)) continue;
    b.islandTotal++;
    if (p.component !== null && p.component !== main) b.islandOk++;
  }
  b.islandTotal += resolution.rejected.filter((r) => isIsland(r.pin)).length;
  const pairs = new Set<string>();
  for (const pin of pins) for (const n of pin.near) pairs.add(pin.id < n ? pin.id + '|' + n : n + '|' + pin.id);
  for (const key of [...pairs].sort()) {
    const [ida, idb] = key.split('|') as [string, string];
    b.nearTotal++;
    const a = byId.get(ida);
    const c = byId.get(idb);
    if (!a || !c) continue;
    if (isIsland(a.pin) || isIsland(c.pin) || (a.component !== null && a.component === c.component)) b.nearOk++;
  }
  const W_ = FIT_WEIGHTS;
  const max = W_.land * b.landTotal + W_.island * b.islandTotal + W_.near * b.nearTotal;
  const got = W_.land * b.landOk + W_.island * b.islandOk + W_.near * b.nearOk;
  return { score: max === 0 ? 1000 : Math.floor((got * 1000) / max), breakdown: b, resolution };
}

/**
 * Try a bounded list of seeds (optionally crossed with parameter variants) and return the best.
 * Ties go to the earliest candidate in list order, so the result is deterministic.
 */
export function fitSeeds(
  pins: readonly Pin[],
  seeds: readonly string[],
  baseParams: Partial<WorldParams> = {},
  variants: readonly Partial<WorldParams>[] = [{}],
): FitResult {
  const total = seeds.length * variants.length;
  if (seeds.length === 0 || variants.length === 0 || total > FIT_LIMITS.maxCandidates) {
    throw new WorldMapError('InvalidSeedList', `InvalidSeedList: 1-${FIT_LIMITS.maxCandidates} candidates`);
  }
  let best: FitResult | null = null;
  for (const seed of seeds) {
    for (const v of variants) {
      const params = { ...baseParams, ...v };
      const world = generateWorld(seed, params);
      const r = scoreFit(world, pins);
      if (!best || r.score > best.score) best = { seed, params, score: r.score, breakdown: r.breakdown, resolution: r.resolution };
    }
  }
  return best!;
}
