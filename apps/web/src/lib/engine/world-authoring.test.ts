import { describe, expect, it, vi } from 'vitest';

// The module imports the supabase server client and the AI gateway at load
// time. Stub the collaborators so no real env / network is needed — the DB
// paths are covered by supabase/tests/gm_canon_edit.sql. The schema, `liveArcs`,
// `currentArc`, and `readArcPlan` are pure and exercised directly.

const hoisted = vi.hoisted(() => {
  class FakeStructuredOutputError extends Error {}
  return {
    FakeStructuredOutputError,
    role: 'gm' as 'gm' | 'player',
    structured: 'ok' as 'ok' | 'unparseable' | 'transport',
    lastCall: null as { role: string; systemPrompt: string; userPrompt: string } | null,
  };
});

vi.mock('@/lib/supabase/server', () => ({
  // Minimal stub: the only server read reached by these tests is
  // `getArcPlan`'s `stories.select('turn_config')`. Writes are covered by
  // supabase/tests/gm_canon_edit.sql, not here.
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          single: async () => ({ data: { turn_config: {} }, error: null }),
        }),
      }),
    }),
  }),
}));

vi.mock('@/lib/engine/membership', () => ({
  assertMember: async () => {},
  requireRole: async () => {
    if (hoisted.role !== 'gm') {
      throw new Error('Only the story owner or GM may do this.');
    }
  },
}));

vi.mock('@/lib/engine/stories', () => ({
  getStory: async () => ({
    title: 'Test Story',
    modelConfig: {},
    universeId: null,
    universeVersion: null,
  }),
}));

vi.mock('@/lib/engine/entities', () => ({
  listEntities: async () => [{ name: 'Aya', status: 'active' }],
}));

vi.mock('@/lib/engine/chapters', () => ({
  listChapters: async () => [{ turnNumber: 1, prose: 'The hall was quiet.' }],
}));

vi.mock('@/lib/engine/universes', () => ({
  getUniverseVersion: async () => null,
}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key' }),
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: () => ({ assertWithinBudget: async () => {} }),
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => async () => {},
}));

vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: hoisted.FakeStructuredOutputError,
  callStructured: async (_deps: unknown, args: { role: string; systemPrompt: string; userPrompt: string }) => {
    hoisted.lastCall = { role: args.role, systemPrompt: args.systemPrompt, userPrompt: args.userPrompt };
    if (hoisted.structured === 'transport') {
      throw new Error('network down');
    }
    if (hoisted.structured === 'unparseable') {
      throw new hoisted.FakeStructuredOutputError('unparseable after retry');
    }
    return {
      data: [
        { name: 'Drafted Arc', summary: 'A drafted throughline.', characters: ['Aya'], kind: 'plot', chaptersAway: 2 },
      ],
    };
  },
}));

import {
  ArcPlanGenerationError,
  arcPlanSchema,
  currentArc,
  draftArcPlan,
  liveArcs,
  readArcPlan,
  reviseArcPlan,
  type ArcPlan,
} from '@/lib/engine/world-authoring';

const validPlan: unknown = [
  {
    name: 'The Border Incident',
    summary: 'A skirmish at the Konoha–Suna border pulls the squad into a proxy war.',
    characters: ['Sammy Uchiha', 'Noah'],
    kind: 'plot',
    chaptersAway: 3,
  },
  {
    name: 'Recovery at the compound',
    summary: 'Downtime: training, politics, and a funeral.',
    characters: [],
    kind: 'downtime',
    chaptersAway: 0,
    active: true,
  },
];

describe('arcPlanSchema', () => {
  it('accepts a valid two-arc plan', () => {
    const parsed = arcPlanSchema.parse(validPlan);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.characters).toEqual(['Sammy Uchiha', 'Noah']);
    expect(parsed[1]?.active).toBe(true);
  });

  it('defaults characters to an empty array when omitted', () => {
    const parsed = arcPlanSchema.parse([{ name: 'A', summary: 'B', kind: 'plot', chaptersAway: 1 }]);
    expect(parsed[0]?.characters).toEqual([]);
  });

  it('rejects an entry with a missing name', () => {
    expect(() => arcPlanSchema.parse([{ summary: 'no name', kind: 'plot', chaptersAway: 1 }])).toThrow();
  });

  it('rejects a negative chaptersAway', () => {
    expect(() =>
      arcPlanSchema.parse([{ name: 'A', summary: 'B', kind: 'plot', chaptersAway: -1 }]),
    ).toThrow();
  });

  it('accepts a track and a valid backward startsAfter', () => {
    const parsed = arcPlanSchema.parse([
      { name: 'War', summary: 'x', kind: 'plot', chaptersAway: 1, active: true },
      { name: 'Recovery', summary: 'y', kind: 'downtime', chaptersAway: 4, startsAfter: 'War' },
      { name: 'Side thread', summary: 'z', kind: 'plot', chaptersAway: 2, track: 'gino' },
    ]);
    expect(parsed[1]?.startsAfter).toBe('War');
    expect(parsed[2]?.track).toBe('gino');
  });

  it('accepts active + startsAfter on the same entry (active wins at runtime)', () => {
    const parsed = arcPlanSchema.parse([
      { name: 'A', summary: 'x', kind: 'plot', chaptersAway: 0 },
      { name: 'B', summary: 'y', kind: 'plot', chaptersAway: 1, active: true, startsAfter: 'A' },
    ]);
    expect(parsed[1]?.active).toBe(true);
    expect(parsed[1]?.startsAfter).toBe('A');
  });

  it('rejects a startsAfter naming a missing arc', () => {
    expect(() =>
      arcPlanSchema.parse([{ name: 'A', summary: 'x', kind: 'plot', chaptersAway: 1, startsAfter: 'Nope' }]),
    ).toThrow();
  });

  it('rejects a startsAfter naming a later arc (forward reference)', () => {
    expect(() =>
      arcPlanSchema.parse([
        { name: 'A', summary: 'x', kind: 'plot', chaptersAway: 1, startsAfter: 'B' },
        { name: 'B', summary: 'y', kind: 'plot', chaptersAway: 2 },
      ]),
    ).toThrow();
  });

  it('rejects an arc that starts after itself', () => {
    expect(() =>
      arcPlanSchema.parse([
        { name: 'A', summary: 'x', kind: 'plot', chaptersAway: 1 },
        { name: 'B', summary: 'y', kind: 'plot', chaptersAway: 2, startsAfter: 'B' },
      ]),
    ).toThrow();
  });

  it('still parses a plan with neither track nor startsAfter unchanged', () => {
    const parsed = arcPlanSchema.parse(validPlan);
    expect(parsed[0]?.track).toBeUndefined();
    expect(parsed[0]?.startsAfter).toBeUndefined();
  });
});

describe('liveArcs', () => {
  it('returns every arc marked active, in list order', () => {
    const plan = arcPlanSchema.parse([
      { name: 'Sammy arc', summary: 'x', kind: 'plot', chaptersAway: 0, active: true },
      { name: 'Noah arc', summary: 'y', kind: 'plot', chaptersAway: 0, active: true, track: 'noah' },
      { name: 'Later plot', summary: 'z', kind: 'plot', chaptersAway: 6 },
      { name: 'David arc', summary: 'w', kind: 'downtime', chaptersAway: 1, active: true, track: 'david' },
    ]);
    expect(liveArcs(plan).map((arc) => arc.name)).toEqual(['Sammy arc', 'Noah arc', 'David arc']);
  });

  it('ignores track — two active arcs on the same track are both live', () => {
    const plan = arcPlanSchema.parse([
      { name: 'A', summary: 'x', kind: 'plot', chaptersAway: 0, active: true, track: 'main' },
      { name: 'B', summary: 'y', kind: 'plot', chaptersAway: 1, active: true, track: 'main' },
    ]);
    expect(liveArcs(plan).map((arc) => arc.name)).toEqual(['A', 'B']);
  });

  it('returns an active arc regardless of an unmet startsAfter (active wins)', () => {
    const plan = arcPlanSchema.parse([
      { name: 'War', summary: 'x', kind: 'plot', chaptersAway: 1 },
      { name: 'Recovery', summary: 'y', kind: 'downtime', chaptersAway: 4, active: true, startsAfter: 'War' },
    ]);
    expect(liveArcs(plan).map((arc) => arc.name)).toEqual(['Recovery']);
  });

  it('returns [] when nothing is marked active', () => {
    const plan = arcPlanSchema.parse([
      { name: 'A', summary: 'x', kind: 'plot', chaptersAway: 2 },
      { name: 'B', summary: 'y', kind: 'plot', chaptersAway: 5 },
    ]);
    expect(liveArcs(plan)).toEqual([]);
    expect(currentArc(plan)).toBeNull();
  });

  it('currentArc returns the first active arc, or null', () => {
    const plan = arcPlanSchema.parse(validPlan);
    expect(currentArc(plan)?.name).toBe('Recovery at the compound');
    expect(currentArc([] as ArcPlan)).toBeNull();
  });
});

describe('readArcPlan', () => {
  it('reads a plan out of turn_config', () => {
    expect(readArcPlan({ arc_plan: validPlan })).toHaveLength(2);
  });

  it('returns an empty plan for a malformed or absent value', () => {
    expect(readArcPlan(null)).toEqual([]);
    expect(readArcPlan({})).toEqual([]);
    expect(readArcPlan({ arc_plan: 'not an array' })).toEqual([]);
    expect(readArcPlan({ arc_plan: [{ name: 'A' }] })).toEqual([]);
  });
});

describe('draftArcPlan / reviseArcPlan', () => {
  it('draftArcPlan returns the parsed plan and calls the arc_planner role', async () => {
    hoisted.role = 'gm';
    hoisted.structured = 'ok';
    const plan = await draftArcPlan('story-1', 'user-1', 'three arcs to a tournament');
    expect(plan).toHaveLength(1);
    expect(plan[0]?.name).toBe('Drafted Arc');
    expect(hoisted.lastCall?.role).toBe('arc_planner');
  });

  it('draftArcPlan throws ArcPlanGenerationError on unparseable model output', async () => {
    hoisted.role = 'gm';
    hoisted.structured = 'unparseable';
    await expect(draftArcPlan('story-1', 'user-1')).rejects.toBeInstanceOf(ArcPlanGenerationError);
  });

  it('draftArcPlan propagates a transport error unchanged', async () => {
    hoisted.role = 'gm';
    hoisted.structured = 'transport';
    await expect(draftArcPlan('story-1', 'user-1')).rejects.toThrow('network down');
  });

  it('reviseArcPlan rejects an empty instruction before any model call', async () => {
    hoisted.role = 'gm';
    hoisted.structured = 'ok';
    hoisted.lastCall = null;
    await expect(reviseArcPlan('story-1', 'user-1', '   ')).rejects.toThrow(/instruction/i);
    expect(hoisted.lastCall).toBeNull();
  });

  it('both reject a non-owner/GM', async () => {
    hoisted.role = 'player';
    hoisted.structured = 'ok';
    await expect(draftArcPlan('story-1', 'user-1', 'x')).rejects.toThrow();
    await expect(reviseArcPlan('story-1', 'user-1', 'do a thing')).rejects.toThrow();
  });
});
