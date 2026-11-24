import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { DIFFICULTIES } from '@/lib/engine/resolution-models';
import { gatekeeperCheckRequest } from './gatekeeper-schema';
import { gatekeeperBatchSchema, gatekeeperBatchSchemaWithChecks } from './gatekeeper-batch-schema';

const ids = ['a', 'b'];
const entry = (submission_id: string) => ({ submission_id, verdict: 'allow', reasoning: 'Fits.', imposed_limits: ['Once.'], suggested_alternative: 'Wait.', narrative_cost: 'Time.' });
const payload = () => ({ actions: ids.map(entry) });

describe('Gatekeeper exact batch coverage', () => {
  it.each([1, 2, 4, 8])('accepts %i actions in any order', (count) => {
    const ids = Array.from({ length: count }, (_, i) => `s${i}`);
    expect(gatekeeperBatchSchema(ids).safeParse({ actions: ids.map(entry).reverse() }).success).toBe(true);
  });
  it.each(['missing', 'duplicate', 'foreign', 'extra', 'unknown entry', 'unknown root', 'dice', 'limits count', 'long reasoning', 'long limit', 'long alternative', 'long cost'])('rejects %s', (kind) => {
    const value = payload();
    if (kind === 'missing') value.actions.pop();
    if (kind === 'duplicate') value.actions[1]!.submission_id = 'a';
    if (kind === 'foreign') value.actions[1]!.submission_id = 'c';
    if (kind === 'extra') value.actions.push(entry('a'));
    if (kind === 'unknown entry') Object.assign(value.actions[0]!, { extra: true });
    if (kind === 'unknown root') Object.assign(value, { extra: true });
    if (kind === 'dice') Object.assign(value.actions[0]!, { uncertain: true });
    if (kind === 'limits count') value.actions[0]!.imposed_limits = Array(9).fill('Limit.');
    if (kind === 'long reasoning') value.actions[0]!.reasoning = 'x'.repeat(601);
    if (kind === 'long limit') value.actions[0]!.imposed_limits = ['x'.repeat(601)];
    if (kind === 'long alternative') value.actions[0]!.suggested_alternative = 'x'.repeat(601);
    if (kind === 'long cost') value.actions[0]!.narrative_cost = 'x'.repeat(601);
    expect(gatekeeperBatchSchema(ids).safeParse(value).success).toBe(false);
  });
  it('refuses empty, oversized or duplicate server id sets', () => {
    for (const ids of [[], ['a', 'a'], Array.from({ length: 9 }, (_, i) => `${i}`)]) {
      expect(() => gatekeeperBatchSchema(ids)).toThrow();
    }
  });
});

describe('Gatekeeper batch check fields', () => {
  const tier = DIFFICULTIES[0];
  const lists = { a: ['k_a'], b: ['k_b', 'k_c'] };
  const schema = gatekeeperBatchSchemaWithChecks(lists);
  const build = (aExtra: object, bExtra: object = {}) => ({ actions: [{ ...entry('a'), ...aExtra }, { ...entry('b'), ...bExtra }] });
  it('accepts no-check tuples and valid per-action tuples', () => {
    expect(schema.safeParse(payload()).success).toBe(true);
    expect(schema.safeParse(build({ uncertain: null, check_key: null, difficulty_tier: null }, { uncertain: false })).success).toBe(true);
    const parsed = schema.parse(build({ uncertain: true, check_key: 'k_a', difficulty_tier: tier }, { uncertain: true, check_key: 'k_c', difficulty_tier: tier }));
    expect(parsed.actions.map((a) => gatekeeperCheckRequest(a))).toEqual([{ key: 'k_a', tier }, { key: 'k_c', tier }]);
  });
  it.each([
    ['true without key', { uncertain: true, difficulty_tier: tier }],
    ['true without tier', { uncertain: true, check_key: 'k_a' }],
    ['false with key', { uncertain: false, check_key: 'k_a' }],
    ['unknown key', { uncertain: true, check_key: 'zz', difficulty_tier: tier }],
    ['unknown tier', { uncertain: true, check_key: 'k_a', difficulty_tier: 'zz' }],
    ['key from another action', { uncertain: true, check_key: 'k_b', difficulty_tier: tier }],
  ])('rejects %s', (_n, extra) => { expect(schema.safeParse(build(extra)).success).toBe(false); });
  it('an empty list rejects true; a reject verdict normalises to no check', () => {
    const empty = gatekeeperBatchSchemaWithChecks({ a: [], b: ['k_b'] });
    expect(empty.safeParse(build({ uncertain: true, check_key: 'k_b', difficulty_tier: tier })).success).toBe(false);
    const parsed = schema.parse(build({ verdict: 'reject', uncertain: true, check_key: 'k_a', difficulty_tier: tier }));
    expect(gatekeeperCheckRequest(parsed.actions[0]!)).toBeNull();
  });
  it('keeps exact coverage and length bounds', () => {
    const v = payload(); v.actions.pop();
    expect(schema.safeParse(v).success).toBe(false);
    const dup = payload(); dup.actions[1]!.submission_id = 'a';
    expect(schema.safeParse(dup).success).toBe(false);
    const long = payload(); long.actions[0]!.reasoning = 'x'.repeat(601);
    expect(schema.safeParse(long).success).toBe(false);
    expect(schema.safeParse({ ...payload(), extra: 1 }).success).toBe(false);
    expect(schema.safeParse(build({ extra: 1 })).success).toBe(false);
    expect(gatekeeperBatchSchemaWithChecks({ only: [] }).safeParse({ actions: [entry('only')] }).success).toBe(true);
    expect(() => gatekeeperBatchSchemaWithChecks({})).toThrow();
  });
  it('plain schema still agrees on fixed inputs', () => {
    const plain = gatekeeperBatchSchema(ids);
    expect(plain.safeParse(payload()).success).toBe(true);
    expect(plain.safeParse(build({ uncertain: false })).success).toBe(false);
    expect(plain.safeParse(build({ check_key: null })).success).toBe(false);
  });
  it('gives short, specific errors for a foreign key, a missing action and a duplicate', () => {
    const eight = Array.from({ length: 8 }, (_, n) => `s${n}`);
    const own = Object.fromEntries(eight.map((id, n) => [id, [`k${n}a`, `k${n}b`]]));
    const big = gatekeeperBatchSchemaWithChecks(own);
    const actions = eight.map((id) => entry(id));
    const foreign = { actions: actions.map((a, n) => (n === 7 ? { ...a, uncertain: true, check_key: 'k0a', difficulty_tier: tier } : a)) };
    const r = big.safeParse(foreign);
    expect(r.success).toBe(false);
    const text = r.success ? '' : r.error.message;
    const issue = r.success ? undefined : r.error.issues[0];
    expect(issue?.path).toEqual(['actions', 7, 'check_key']);
    expect(text.length).toBeLessThan(600);
    const missing = big.safeParse({ actions: actions.slice(1) });
    expect(missing.success).toBe(false);
    expect(missing.success ? '' : missing.error.message).toMatch(/at least 8|exactly 8|8 items/i);
    const dup = big.safeParse({ actions: [...actions.slice(0, 7), entry('s0')] });
    expect(dup.success ? '' : dup.error.message).toContain('Each submission must occur exactly once.');
  });
  it('emits no not construct for an empty usable list', () => {
    const json = JSON.stringify(z.toJSONSchema(gatekeeperBatchSchemaWithChecks({ a: [], b: [] }), { target: 'draft-07' }));
    expect(json).not.toContain('"not"');
  });
});
