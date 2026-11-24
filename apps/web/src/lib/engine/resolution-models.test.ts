import { describe, expect, it } from 'vitest';
import { gradeDicePool, gradeSingleDie, registeredResolutionModels, ResolutionConfigurationError, resolveField, resolveResolutionModel, OUTCOMES } from './resolution-models';
import type { EntitySchema } from './schema';
import type { RandomSource } from './dice-notation';
import { resolutionFactories } from './resolution-models';
import type { ResolutionModelName } from './resolution-models';

// This directly checks the production table: adding a slug without a factory fails typecheck.
type Assert<T extends true> = T;
type RegistryIsExhaustive = Assert<Exclude<ResolutionModelName, keyof typeof resolutionFactories> extends never ? true : false>;
const registryIsExhaustive: RegistryIsExhaustive = true;
void registryIsExhaustive;

const schema: EntitySchema = { entity_types: { actor: { label: 'Actor', fields: [{ key: 'value', type: 'number' }, { key: 'meter', type: 'resource', max: 100 }, { key: 'label', type: 'string' }] } } };
const binding = { entityType: 'actor', fieldKey: 'value', scale: 1, offset: 0 };
const checks = { test: binding };
function seeded(seed: number): RandomSource { let state = seed >>> 0; return { nextInt(min, max) { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return min + Math.floor(state / 0x100000000 * (max - min)); } }; }
function fixture(faces: number[]): RandomSource { let index = 0; return { nextInt() { return faces[index++]!; } }; }

describe('resolution registry and fields', () => {
  it('enumerates every grade returned by both graders', () => {
    const observed = new Set<string>();
    for (let face = 1; face <= 6; face++) for (let total = -1; total <= 8; total++) observed.add(gradeSingleDie(face, total, 4, 6, 1, true));
    for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let required = 1; required <= 3; required++) observed.add(gradeDicePool([a,b], 5, required, 1));
    expect([...observed].sort()).toEqual([...OUTCOMES].sort());
  });
  it('registers all models, rejects unknown models and none returns no roll', () => {
    expect(registeredResolutionModels()).toEqual(['none', 'single_die', 'dice_pool']);
    expect(() => resolveResolutionModel('other', {})).toThrow('Unknown resolution model: other');
    const none = resolveResolutionModel('none', {});
    expect(none.automaticChecksEnabled).toBe(false);
    expect(none.roll('x', schema, 'actor', {}, 'easy', fixture([]))).toBeNull();
    expect(() => resolveResolutionModel('none', { extra: 1 })).toThrow('Unrecognized key');
  });
  it('validates config limits, keys, ordering and unknown properties', () => {
    for (const [config, message] of [[{ checks: {} }, 'checks'], [{ checks: { Bad: binding } }, 'Invalid'], [{ checks, sides: 1 }, 'sides'], [{ checks, extra: 1 }, 'Unrecognized key'], [{ checks, tiers: { easy: 4, standard: 3, hard: 5, extreme: 6 } }, 'tiers'], [{ checks: { x: { ...binding, scale: Infinity } } }, 'scale']] as const) expect(() => resolveResolutionModel('single_die', config)).toThrow(message);
    expect(() => resolveResolutionModel('dice_pool', { checks, sides: 4 })).toThrow('Invalid input');
  });
  it('resolves snapshots and rejects missing, mismatched, nonnumeric and invalid primitive values', () => {
    expect(resolveField({ ...binding, scale: 0.5, offset: -1 }, schema, 'actor', { value: 7 })).toEqual({ ...binding, scale: 0.5, offset: -1, rawValue: 7, contribution: 2 });
    expect(resolveField({ ...binding, fieldKey: 'meter', component: 'max' }, schema, 'actor', { meter: { current: 3, max: 9 } }).contribution).toBe(9);
    for (const [b, type, values, message] of [[binding, 'other', { value: 1 }, 'mismatched entity'], [binding, 'actor', {}, 'Missing or nonnumeric'], [binding, 'actor', { value: '3' }, 'Missing or nonnumeric'], [binding, 'actor', { value: Infinity }, 'Missing or nonnumeric'], [binding, 'actor', { value: 101 }, 'Contribution out of bounds'], [{ ...binding, fieldKey: 'missing' }, 'actor', {}, 'Missing field'], [{ ...binding, fieldKey: 'meter' }, 'actor', { meter: { current: 2 } }, 'Invalid field primitive'], [{ ...binding, component: 'current' }, 'actor', { value: 1 }, 'Invalid field primitive'], [{ ...binding, fieldKey: 'label' }, 'actor', { label: 1 }, 'Invalid field primitive']] as const) expect(() => resolveField(b, schema, type, values)).toThrow(message);
  });
});

describe('grading and rolling', () => {
  it('covers all single boundaries and critical precedence', () => {
    expect([1, 9, 10, 12, 20].map(n => gradeSingleDie(n, n, 12, 20, 2, true))).toEqual(['critical_failure', 'failure', 'partial', 'success', 'critical_success']);
    expect(gradeSingleDie(1, 100, 12, 20, 2, true)).toBe('critical_failure');
    expect(gradeSingleDie(20, -100, 12, 20, 2, true)).toBe('critical_success');
    expect(gradeSingleDie(1, 1, 1, 20, 0, false)).toBe('success');
    for (let face = 1; face <= 6; face++) for (let target = 1; target <= 6; target++) expect(gradeSingleDie(face, face, target, 6, 1, false)).toBe(face >= target ? 'success' : face === target - 1 ? 'partial' : 'failure');
  });
  it('exhausts small pools and verifies all precedence and boundaries', () => {
    expect([[1,1], [2,3], [5,2], [5,6], [5,5,6,6]].map(f => gradeDicePool(f, 5, 2, 2))).toEqual(['critical_failure', 'failure', 'partial', 'success', 'critical_success']);
    for (let a = 1; a <= 3; a++) for (let b = 1; b <= 3; b++) for (let required = 1; required <= 3; required++) {
      const hits = Number(a >= 3) + Number(b >= 3);
      const expected = a === 1 && b === 1 ? 'critical_failure' : hits >= required + 1 ? 'critical_success' : hits >= required ? 'success' : hits === required - 1 ? 'partial' : 'failure';
      expect(gradeDicePool([a,b], 3, required, 1)).toBe(expected);
    }
  });
  it('consumes exact faces and computes face sum separately from hits', () => {
    const model = resolveResolutionModel('dice_pool', { checks, baseDice: 4 });
    expect(model.roll('test', schema, 'actor', { value: 0 }, 'standard', fixture([5,5,6,6]))).toMatchObject({ notation: '4d6', faces: [5,5,6,6], dieSum: 22, total: 22, successCount: 4, outcome: 'critical_success' });
  });
  it('is reproducible with seeded sources and invariant under a field rename', () => {
    const model = resolveResolutionModel('single_die', { checks });
    const a = model.roll('test', schema, 'actor', { value: 2 }, 'standard', seeded(42));
    expect(model.roll('test', schema, 'actor', { value: 2 }, 'standard', seeded(42))).toEqual(a);
    const renamed: EntitySchema = { entity_types: { actor: { label: 'Actor', fields: [{ key: 'renamed', type: 'number' }] } } };
    const b = resolveResolutionModel('single_die', { checks: { test: { ...binding, fieldKey: 'renamed' } } }).roll('test', renamed, 'actor', { renamed: 2 }, 'standard', seeded(42));
    expect(b).toMatchObject({ faces: a!.faces, total: a!.total, outcome: a!.outcome });
  });
  it('rejects bad sizes and missing values before consuming random faces', () => {
    let draws = 0; const random = { nextInt: () => { draws++; return 1; } };
    const model = resolveResolutionModel('dice_pool', { checks });
    expect(() => model.roll('test', schema, 'actor', { value: -1 }, 'easy', random)).toThrow('Pool size out of bounds');
    expect(() => model.roll('test', schema, 'actor', {}, 'easy', random)).toThrow('Missing or nonnumeric field value');
    expect(draws).toBe(0);
  });
});

describe('review regression coverage', () => {
  it('protects prototype names in entity and value lookups', () => {
    for (const key of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(() => resolveField({ ...binding, entityType: key }, schema, key, {})).toThrow('Unknown entity type');
      expect(() => resolveField({ ...binding, fieldKey: key }, schema, 'actor', {})).toThrow('Missing field');
      const s: EntitySchema = { entity_types: { actor: { label: 'A', fields: [{ key, type: 'number' }] } } };
      expect(() => resolveField({ ...binding, fieldKey: key }, s, 'actor', {})).toThrow('Missing or nonnumeric field value');
      expect(() => resolveResolutionModel('single_die', { checks }).roll(key, schema, 'actor', {}, 'easy', fixture([]))).toThrow('Unknown check');
    }
    expect(() => resolveField({ ...binding, entityType: 'missing' }, schema, 'missing', {})).toThrow('Unknown entity type');
    expect(() => resolveField(binding, schema, 'actor', Object.create({ value: 2 }))).toThrow('Missing or nonnumeric');
  });
  it('exposes default config and JSON-stable complete receipts', () => {
    const single = resolveResolutionModel('single_die', { checks });
    expect(single.config).toEqual({ checks, sides: 20, tiers: { easy: 8, standard: 12, hard: 16, extreme: 20 }, partialMargin: 2, naturalCriticals: true });
    const pool = resolveResolutionModel('dice_pool', { checks });
    expect(pool.config).toEqual({ checks, sides: 6, baseDice: 1, hitFace: 5, tiers: { easy: 1, standard: 2, hard: 3, extreme: 4 }, criticalSurplus: 2 });
    expect(resolveResolutionModel('none', {}).config).toEqual({});
    for (const model of [single, pool]) {
      const result = model.roll('test', schema, 'actor', { value: 0 }, 'easy', fixture([5]));
      expect(result).toMatchObject({ model: model.name, checkKey: 'test', modifiers: [{ ...binding, rawValue: 0, contribution: 0 }] });
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
      expect(JSON.parse(JSON.stringify(model.config))).toEqual(model.config);
    }
  });
  it('checks field boundaries, negative floors and resource components', () => {
    for (const n of [-100, 100]) expect(resolveField(binding, schema, 'actor', { value: n }).contribution).toBe(n);
    expect(resolveField({ ...binding, scale: 0.5 }, schema, 'actor', { value: -3 }).contribution).toBe(-2);
    for (const n of [-101, 101]) {
      expect(() => resolveField(binding, schema, 'actor', { value: n })).toThrow('Contribution out of bounds');
      expect(() => resolveField({ ...binding, scale: n }, schema, 'actor', { value: 1 })).toThrow('Invalid binding');
      expect(() => resolveField({ ...binding, offset: n }, schema, 'actor', { value: 1 })).toThrow('Invalid binding');
    }
    const resource = { ...binding, fieldKey: 'meter', component: 'current' as const };
    expect(resolveField(resource, schema, 'actor', { meter: { current: 3, max: 9 } }).rawValue).toBe(3);
    expect(() => resolveField(resource, schema, 'actor', { meter: { current: 'bad' } })).toThrow('Missing or nonnumeric');
    expect(() => resolveField({ ...resource, component: 'max' }, schema, 'actor', { meter: { current: 1 } })).toThrow('Invalid field primitive');
  });
  it('validates catalog, tier and config boundaries with targeted diagnostics', () => {
    expect(() => resolveResolutionModel('single_die', { checks: { ['a'.repeat(64)]: binding }, partialMargin: 0 })).not.toThrow();
    expect(() => resolveResolutionModel('single_die', { checks, partialMargin: 10 })).not.toThrow();
    for (const key of ['a'.repeat(65), 'a-b', '1a', 'a\n']) expect(() => resolveResolutionModel('single_die', { checks: { [key]: binding } })).toThrow('Invalid');
    const catalog = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`a${i}`, binding]));
    expect(() => resolveResolutionModel('single_die', { checks: catalog(32) })).not.toThrow();
    expect(() => resolveResolutionModel('single_die', { checks: catalog(33) })).toThrow('checks');
    for (const partialMargin of [11, 0.5]) expect(() => resolveResolutionModel('single_die', { checks, partialMargin })).toThrow('partialMargin');
    expect(() => resolveResolutionModel('dice_pool', { checks, baseDice: 100 })).not.toThrow();
    expect(() => resolveResolutionModel('dice_pool', { checks, baseDice: 101 })).toThrow('baseDice');
    for (const criticalSurplus of [0, 101]) expect(() => resolveResolutionModel('dice_pool', { checks, criticalSurplus })).toThrow('criticalSurplus');
    for (const hitFace of [1, 7]) expect(() => resolveResolutionModel('dice_pool', { checks, hitFace })).toThrow(hitFace === 1 ? 'hitFace' : 'Invalid input');
    const tiers = (n: number) => ({ easy: n, standard: n, hard: n, extreme: n });
    for (const [slug, limit] of [['single_die', 1000], ['dice_pool', 100]] as const) {
      expect(() => resolveResolutionModel(slug, { checks, tiers: tiers(limit) })).not.toThrow();
      expect(() => resolveResolutionModel(slug, { checks, tiers: tiers(limit + 1) })).toThrow('tiers');
      expect(() => resolveResolutionModel(slug, { checks, tiers: { easy: 1 } })).toThrow('standard');
      expect(() => resolveResolutionModel(slug, { checks, tiers: { ...tiers(1), extra: 1 } })).toThrow('Unrecognized key');
    }
  });
  it('uses resolved model grade interfaces and validates faces and difficulty', () => {
    const none = resolveResolutionModel('none', {});
    expect(none.grade([], 0, 'easy')).toBeNull();
    expect(() => none.resolveField('x', schema, 'actor', {})).toThrow('No checks configured');
    const single = resolveResolutionModel('single_die', { checks });
    for (const [tier, target] of Object.entries({ easy: 8, standard: 12, hard: 16, extreme: 20 }) as ['easy' | 'standard' | 'hard' | 'extreme', number][]) {
      for (const modifier of [0, -5, 3, 100]) for (let face = 1; face <= 20; face++) {
        const total = face + modifier;
        const expected = face === 1 ? 'critical_failure' : face === 20 ? 'critical_success' : total >= target ? 'success' : total >= target - 2 ? 'partial' : 'failure';
        expect(single.grade([face], total, tier)).toBe(expected);
      }
    }
    for (const faces of [[], [1, 2], [0], [21], [1.5]]) expect(() => single.grade(faces, 0, 'easy')).toThrow('Invalid faces');
    expect(() => single.grade([2], 2, 'constructor' as 'easy')).toThrow('Unknown difficulty');
    const pool = resolveResolutionModel('dice_pool', { checks, sides: 4, hitFace: 4 });
    for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) for (let c = 1; c <= 4; c++) for (const [tier, required] of [['easy', 1], ['standard', 2], ['hard', 3], ['extreme', 4]] as const) {
      const faces = [a, b, c], hits = faces.filter(n => n === 4).length;
      const expected = faces.every(n => n === 1) ? 'critical_failure' : hits >= required + 2 ? 'critical_success' : hits >= required ? 'success' : hits === required - 1 ? 'partial' : 'failure';
      expect(pool.grade(faces, a + b + c, tier)).toBe(expected);
    }
    expect(pool.grade([2, 2], 4, 'easy')).toBe('partial');
    expect(pool.grade([1, 1], 2, 'easy')).toBe('critical_failure');
    expect(pool.grade([4, 4, 4], 12, 'standard')).toBe('success');
    expect(() => pool.grade([5], 5, 'easy')).toThrow('Invalid faces');
  });
  it('handles pool size boundaries, contribution, deterministic seeds and zero draws on errors', () => {
    const model = resolveResolutionModel('dice_pool', { checks });
    expect(model.roll('test', schema, 'actor', { value: 0 }, 'easy', fixture([2]))?.notation).toBe('1d6');
    expect(model.roll('test', schema, 'actor', { value: 2 }, 'easy', fixture([2, 3, 4]))?.faces).toEqual([2, 3, 4]);
    expect(model.roll('test', schema, 'actor', { value: 99 }, 'easy', { nextInt: () => 2 })?.faces).toHaveLength(100);
    let draws = 0; const rng = { nextInt: () => { draws++; return 1; } };
    expect(() => model.roll('test', schema, 'actor', { value: 100 }, 'easy', rng)).toThrow('Pool size out of bounds');
    expect(() => resolveResolutionModel('single_die', { checks }).roll('test', schema, 'actor', {}, 'easy', rng)).toThrow('Missing or nonnumeric');
    expect(draws).toBe(0);
    const pool = resolveResolutionModel('dice_pool', { checks, baseDice: 5 });
    const roll = (seed: number) => pool.roll('test', schema, 'actor', { value: 0 }, 'easy', seeded(seed));
    expect(roll(42)).toEqual(roll(42));
    expect(roll(42)?.faces).not.toEqual(roll(43)?.faces);
  });
});

describe('withinRollLimits', () => {
  it('shares the pool bound with roll and is absent where no bound exists', () => {
    const pool = resolveResolutionModel('dice_pool', { checks, baseDice: 1 });
    const snap = (contribution: number) => ({ ...binding, rawValue: 0, contribution });
    expect(pool.withinRollLimits?.(snap(99))).toBe(true);
    expect(pool.withinRollLimits?.(snap(100))).toBe(false);
    expect(pool.withinRollLimits?.(snap(-1))).toBe(false);
    expect(resolveResolutionModel('single_die', { checks }).withinRollLimits).toBeUndefined();
  });
});
