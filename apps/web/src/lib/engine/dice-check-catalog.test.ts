import { describe, expect, it } from 'vitest';
import { usableCheckKeys } from './dice-check-catalog';
import { resolutionFactories, resolveResolutionModel, ResolutionConfigurationError, type ResolutionModel } from './resolution-models';
import type { EntitySchema } from './schema';

const schema: EntitySchema = { entity_types: {
  actor: { label: 'Actor', fields: [{ key: 'num', type: 'number' }, { key: 'meter', type: 'resource', max: 100 }, { key: 'text', type: 'string' }, { key: 'big', type: 'number' }] },
  place: { label: 'Place', fields: [{ key: 'num', type: 'number' }] },
} };
const b = (fieldKey: string, extra: object = {}) => ({ entityType: 'actor', fieldKey, scale: 1, offset: 0, ...extra });
const checks = {
  zz_last: b('num'), aa_first: b('num', { scale: 2 }), on_meter: b('meter', { component: 'current' }),
  on_text: b('text'), missing: b('absent'), on_big: b('big'), other_type: { entityType: 'place', fieldKey: 'num', scale: 1, offset: 0 },
};
const values = { num: 3, meter: { current: 5, max: 9 }, text: 'x', big: 1000 };

describe('usableCheckKeys', () => {
  it('excludes unresolvable and out-of-bound checks and keeps declaration order', () => {
    const model = resolveResolutionModel('single_die', { checks });
    expect(usableCheckKeys(model, schema, 'actor', values)).toEqual(['zz_last', 'aa_first', 'on_meter']);
    expect(usableCheckKeys(model, schema, 'actor', values)).toEqual(usableCheckKeys(model, schema, 'actor', values));
    expect(usableCheckKeys(model, schema, 'place', { num: 1 })).toEqual(['other_type']);
    expect(usableCheckKeys(model, schema, 'ghost', {})).toEqual([]);
  });
  it('excludes a pool check that would exceed or fall below the limits', () => {
    const model = resolveResolutionModel('dice_pool', { checks: { fits: b('num'), huge: b('num', { offset: 100 }), empty: b('num', { offset: -50 }), nonpos: b('num', { scale: -1, offset: -3 }) }, baseDice: 1 });
    expect(usableCheckKeys(model, schema, 'actor', values)).toEqual(['fits']);
    const wide = resolveResolutionModel('dice_pool', { checks: { a: b('num', { offset: 99 }), b: b('num', { offset: 100 }) }, baseDice: 1 });
    expect(usableCheckKeys(wide, schema, 'actor', { num: 0 })).toEqual(['a']);
  });
  it('yields an empty list for a disabled model', () => {
    expect(usableCheckKeys(resolveResolutionModel('none', {}), schema, 'actor', values)).toEqual([]);
  });
  it('does not depend on a model name', () => {
    const base = resolutionFactories.single_die({ checks });
    const renamed = { ...base, name: 'made_up' } as unknown as ResolutionModel;
    expect(usableCheckKeys(renamed, schema, 'actor', values)).toEqual(usableCheckKeys(base, schema, 'actor', values));
  });
  it('only excludes on the configuration error; any other error propagates', () => {
    const base = resolutionFactories.single_die({ checks });
    const configErr = { ...base, resolveField() { throw new ResolutionConfigurationError('bad'); } } as ResolutionModel;
    expect(usableCheckKeys(configErr, schema, 'actor', values)).toEqual([]);
    const typeErr = { ...base, resolveField() { throw new TypeError('bug'); } } as ResolutionModel;
    expect(() => usableCheckKeys(typeErr, schema, 'actor', values)).toThrow(TypeError);
    const limitErr = { ...base, withinRollLimits() { throw new TypeError('bug'); } } as ResolutionModel;
    expect(() => usableCheckKeys(limitErr, schema, 'actor', values)).toThrow(TypeError);
  });
});
