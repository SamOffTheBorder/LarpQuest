import { describe, expect, it } from 'vitest';
import {
  CODE_CHECKS,
  renderMustNotLines,
  runCodeChecks,
  type CodeCheckContext,
  type CodeFinding,
} from '@/lib/engine/rules/code-checks';
import type { Rule, RuleEntity } from '@/lib/engine/rules/types';

const rule = (id: string, visibility?: 'members' | 'gm'): Rule => ({
  id,
  source: 'engine',
  check: 'x',
  severity: 'block',
  ...(visibility ? { visibility } : {}),
});

const entity = (id: string, status: string, data: Record<string, unknown> = {}): RuleEntity => ({
  id,
  type: 'thing',
  name: `N-${id}`,
  status,
  data,
});

function ctx(overrides: Partial<CodeCheckContext> = {}): CodeCheckContext {
  return {
    entities: [],
    submissions: [],
    progression: null,
    capabilityFieldKeys: () => ['abilities'],
    ...overrides,
  };
}

const DEAD = rule('standard.dead_entity_acts');
const DESTROYED = rule('standard.destroyed_stays_destroyed');
const CAP = rule('standard.capability_gating');

describe('dead_entity_acts', () => {
  it('matches whole value, case-insensitively, with trimming', () => {
    const out = runCodeChecks(
      [DEAD],
      ctx({
        entities: [entity('a', ' DEAD '), entity('b', 'alive')],
        submissions: [{ entityId: 'a' }, { entityId: 'b' }],
      }),
    );
    expect(out.map((f) => f.entityId)).toEqual(['a']);
  });

  it('never matches on a substring', () => {
    const out = runCodeChecks(
      [DEAD],
      ctx({ entities: [entity('a', 'undead'), entity('b', 'deadly')], submissions: [{ entityId: 'a' }, { entityId: 'b' }] }),
    );
    expect(out).toEqual([]);
  });

  it('ignores entities no submission touches', () => {
    const out = runCodeChecks([DEAD], ctx({ entities: [entity('a', 'dead')], submissions: [{ entityId: null }] }));
    expect(out).toEqual([]);
  });
});

describe('destroyed_stays_destroyed', () => {
  it('flags a touched destroyed entity', () => {
    const out = runCodeChecks([DESTROYED], ctx({ entities: [entity('a', 'Destroyed')], submissions: [{ entityId: 'a' }] }));
    expect(out).toHaveLength(1);
    expect(out[0]?.ruleId).toBe('standard.destroyed_stays_destroyed');
  });
});

describe('capability_gating', () => {
  const progression = { statuses: ['locked', 'available', 'mastered'], usableStatuses: ['available', 'mastered'] };
  const hero = entity('h', 'alive', {
    abilities: [
      { id: 'c1', name: 'Fireball', status: 'locked' },
      { id: 'c2', name: 'Spark', status: 'available' },
      { id: 'c3', name: 'Odd', status: 'weird' },
    ],
  });

  it('flags a declared, unusable status only', () => {
    const run = (capabilityId: string) =>
      runCodeChecks([CAP], ctx({ entities: [hero], progression, submissions: [{ entityId: 'h', capabilityId }] }));
    expect(run('c1')).toHaveLength(1);
    expect(run('c2')).toEqual([]);
    expect(run('c3')).toEqual([]); // undeclared status yields no finding
  });

  it('finds nothing without a progression model or usableStatuses', () => {
    const subs = [{ entityId: 'h', capabilityId: 'c1' }];
    expect(runCodeChecks([CAP], ctx({ entities: [hero], progression: null, submissions: subs }))).toEqual([]);
    expect(
      runCodeChecks([CAP], ctx({ entities: [hero], progression: { statuses: ['locked'] }, submissions: subs })),
    ).toEqual([]);
  });
});

describe('runCodeChecks', () => {
  it('skips a rule with no entry', () => {
    expect(CODE_CHECKS['standard.nope']).toBeUndefined();
    expect(runCodeChecks([rule('standard.nope'), rule('constructor')], ctx())).toEqual([]);
  });

  it('catches a throwing checker and reports it', () => {
    const errors: string[] = [];
    const out = runCodeChecks(
      [DEAD],
      ctx({
        entities: [entity('a', 'dead')],
        submissions: [{ entityId: 'a' }],
        // getter that throws when entities are read
      }),
      (id) => errors.push(id),
    );
    expect(out).toHaveLength(1);

    const bad = ctx({ submissions: [{ entityId: 'a' }] });
    Object.defineProperty(bad, 'entities', {
      get() {
        throw new Error('boom');
      },
    });
    const caught = runCodeChecks([DEAD, DESTROYED], bad, (id) => errors.push(id));
    expect(caught).toEqual([]);
    expect(errors).toEqual(['standard.dead_entity_acts', 'standard.destroyed_stays_destroyed']);
  });

  it('orders by rule position, then entity id, and carries visibility', () => {
    const entities = [entity('b', 'dead'), entity('a', 'dead'), entity('c', 'ruined')];
    const submissions = [{ entityId: 'b' }, { entityId: 'a' }, { entityId: 'c' }];
    const out = runCodeChecks([DESTROYED, rule('standard.dead_entity_acts', 'gm')], ctx({ entities, submissions }));
    expect(out.map((f) => `${f.ruleId}:${f.entityId}:${f.visibility}`)).toEqual([
      'standard.destroyed_stays_destroyed:c:members',
      'standard.dead_entity_acts:a:gm',
      'standard.dead_entity_acts:b:gm',
    ]);
  });
});

describe('renderMustNotLines', () => {
  const finding = (i: number, visibility: 'members' | 'gm' = 'members'): CodeFinding => ({
    ruleId: 'r',
    entityId: `e${i}`,
    description: `d${i}`,
    visibility,
  });

  it('lists up to 8 in full', () => {
    expect(renderMustNotLines(Array.from({ length: 8 }, (_, i) => finding(i)))).toHaveLength(8);
  });

  it('shows 7 plus "and N more" past 8', () => {
    const lines = renderMustNotLines(Array.from({ length: 12 }, (_, i) => finding(i)));
    expect(lines).toHaveLength(8);
    expect(lines[6]).toBe('d6');
    expect(lines[7]).toBe('and 5 more');
  });

  it('never includes gm findings', () => {
    expect(renderMustNotLines([finding(1, 'gm'), finding(2)])).toEqual(['d2']);
  });
});
