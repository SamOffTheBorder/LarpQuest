import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '@/lib/engine/resolution-models';
import { gatekeeperCheckRequest, gatekeeperVerdictSchema, gatekeeperVerdictSchemaWithChecks } from './gatekeeper-schema';

const usable = ['k_one', 'k_two'];
const tier = DIFFICULTIES[1];
const core = { verdict: 'allow', reasoning: 'Fits.' };
const schema = gatekeeperVerdictSchemaWithChecks(usable);
const ok = (v: unknown, s = schema) => s.safeParse(v).success;

describe('per-action check fields', () => {
  it('accepts absent, null and false tuples as no check', () => {
    for (const extra of [{}, { uncertain: null, check_key: null, difficulty_tier: null }, { uncertain: false }, { uncertain: false, check_key: null, difficulty_tier: null }]) {
      const parsed = schema.parse({ ...core, ...extra });
      expect(gatekeeperCheckRequest(parsed)).toBeNull();
    }
  });
  it('accepts a full valid tuple and normalises it', () => {
    const parsed = schema.parse({ ...core, uncertain: true, check_key: 'k_two', difficulty_tier: tier });
    expect(gatekeeperCheckRequest(parsed)).toEqual({ key: 'k_two', tier });
  });
  it.each([
    ['true without key', { uncertain: true, difficulty_tier: tier }],
    ['true without tier', { uncertain: true, check_key: 'k_one' }],
    ['true with nothing', { uncertain: true }],
    ['false with key', { uncertain: false, check_key: 'k_one' }],
    ['false with tier', { uncertain: false, difficulty_tier: tier }],
    ['absent with key and tier', { check_key: 'k_one', difficulty_tier: tier }],
    ['unknown key', { uncertain: true, check_key: 'nope', difficulty_tier: tier }],
    ['unknown tier', { uncertain: true, check_key: 'k_one', difficulty_tier: 'nope' }],
  ])('rejects %s', (_n, extra) => { expect(ok({ ...core, ...extra })).toBe(false); });
  it('an empty catalog rejects true but accepts no check', () => {
    const empty = gatekeeperVerdictSchemaWithChecks([]);
    expect(ok({ ...core, uncertain: true, check_key: 'k_one', difficulty_tier: tier }, empty)).toBe(false);
    expect(ok({ ...core, uncertain: true }, empty)).toBe(false);
    expect(ok({ ...core, uncertain: false }, empty)).toBe(true);
    expect(ok(core, empty)).toBe(true);
  });
  it('a reject with a valid tuple parses and yields no check', () => {
    const parsed = schema.parse({ verdict: 'reject', reasoning: 'No.', uncertain: true, check_key: 'k_one', difficulty_tier: tier });
    expect(gatekeeperCheckRequest(parsed)).toBeNull();
    expect(ok({ verdict: 'reject', reasoning: 'No.', uncertain: true, check_key: 'bad', difficulty_tier: tier })).toBe(false);
  });
  it('legacy outputs parse identically through both schemas', () => {
    const legacy = { verdict: 'allow_with_limits', reasoning: 'R', imposed_limits: ['a'], suggested_alternative: 's', narrative_cost: 'c' };
    expect(schema.parse(legacy)).toEqual(gatekeeperVerdictSchema.parse(legacy));
  });
  it('plain schema is unchanged on fixed inputs', () => {
    const plain = (v: unknown) => gatekeeperVerdictSchema.safeParse(v).success;
    expect(plain(core)).toBe(true);
    expect(plain({ ...core, imposed_limits: [''] })).toBe(false);
    expect(plain({ verdict: 'maybe', reasoning: 'x' })).toBe(false);
    expect(plain({ ...core, reasoning: '' })).toBe(false);
    expect(gatekeeperVerdictSchema.parse({ ...core, uncertain: true })).toEqual(core);
  });
  it('emits no not construct for an empty usable list', () => {
    const json = JSON.stringify(z.toJSONSchema(gatekeeperVerdictSchemaWithChecks([]), { target: 'draft-07' }));
    expect(json).not.toContain('"not"');
  });
});
