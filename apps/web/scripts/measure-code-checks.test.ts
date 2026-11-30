import { describe, expect, it } from 'vitest';
import { resolveProgressionModel } from '@/lib/engine/progression-models';
import { assertLoopback, inferCapabilityFieldKeys, loadSnapshots, measure } from './measure-code-checks';

describe('measure-code-checks', () => {
  const file = loadSnapshots();

  it('covers each rule with a positive and a negative case, including an undeclared status', () => {
    for (const rule of [
      'standard.dead_entity_acts',
      'standard.destroyed_stays_destroyed',
      'standard.capability_gating',
    ]) {
      const cases = file.cases.filter((c) => c.rule === rule);
      expect(cases.some((c) => c.expected.length > 0)).toBe(true);
      expect(cases.some((c) => c.expected.length === 0)).toBe(true);
    }
    expect(file.cases.some((c) => c.id.includes('undeclared'))).toBe(true);
  });

  it('agrees on every hand-built case with no false positives or misses', () => {
    const report = measure(file);
    expect(report.cases.filter((c) => !c.agreed)).toEqual([]);
    expect(report).toMatchObject({ agreed: report.total, falsePositives: 0, misses: 0 });
  });

  it('reports a false positive and a miss when the expectation is wrong', () => {
    const positive = file.cases.find((c) => c.id === 'dead-positive');
    const negative = file.cases.find((c) => c.id === 'dead-negative-alive');
    if (!positive || !negative) throw new Error('fixture cases missing');
    const wrong = {
      ...file,
      cases: [
        { ...positive, expected: [] },
        { ...negative, expected: [{ ruleId: 'standard.dead_entity_acts', entityId: 'e1' }] },
      ],
    };
    expect(measure(wrong)).toMatchObject({ agreed: 0, falsePositives: 1, misses: 1 });
  });

  it('takes capability statuses from the registry, not from the fixture', () => {
    const registry = resolveProgressionModel('ability_unlock');
    const statuses = registry.describe?.()?.statuses ?? [];
    expect(file.progression.statuses).toEqual(statuses);
    expect(file.progression.usableStatuses).toEqual(registry.usableStatuses);
    const used = file.cases.flatMap((c) =>
      c.entities.flatMap((e) => Object.values(e.data).flatMap((v) => (Array.isArray(v) ? v : []))),
    ) as { status: string }[];
    expect(used.some((i) => statuses.includes(i.status) && !registry.usableStatuses?.includes(i.status))).toBe(true);
    expect(file.cases.find((c) => c.id === 'capability-negative-undeclared-status')?.entities[0]?.data).toMatchObject({
      abilities: [{ status: expect.not.stringMatching(new RegExp(`^(${statuses.join('|')})$`)) }],
    });
  });

  it('infers capability list fields and refuses non-local URLs', () => {
    const entity = {
      id: 'a',
      type: 't',
      name: 'n',
      status: 's',
      data: { x: [{ id: '1', status: 'a' }], y: [1], z: 'q' },
    };
    expect(inferCapabilityFieldKeys(entity)).toEqual(['x']);
    expect(() => assertLoopback('https://example.supabase.co')).toThrow(/non-local/);
    expect(assertLoopback('http://127.0.0.1:55321').hostname).toBe('127.0.0.1');
  });
});
