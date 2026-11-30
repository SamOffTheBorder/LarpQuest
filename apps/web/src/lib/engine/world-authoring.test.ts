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
    turnConfig: {} as Record<string, unknown>,
    structured: 'ok' as 'ok' | 'unparseable' | 'transport',
    chapterRows: [] as Record<string, unknown>[],
    lastCall: null as { role: string; systemPrompt: string; userPrompt: string } | null,
    rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
  };
});

vi.mock('@/lib/supabase/server', () => ({
  // Minimal stub: the only server read reached by these tests is
  // `getArcPlan`'s `stories.select('turn_config')`. Writes are covered by
  // supabase/tests/gm_canon_edit.sql, not here.
  createServiceRoleClient: () => ({
    // Writes go through apply_arc_plan_edit; record the call.
    rpc: async (fn: string, args: Record<string, unknown>) => {
      hoisted.rpcCalls.push({ fn, args });
      return { data: 'applied', error: null };
    },
    from: (table: string) => {
      if (table === 'chapters') {
        // Honours is(col, null) so the live-only filter is a real assertion.
        const nulls: string[] = [];
        const builder = {
          select: () => builder,
          eq: () => builder,
          is: (col: string) => {
            nulls.push(col);
            return builder;
          },
          order: async () => ({
            data: hoisted.chapterRows.filter((row) => nulls.every((col) => (row[col] ?? null) === null)),
            error: null,
          }),
        };
        return builder;
      }
      return {
        select: () => ({
          eq: () => ({
            single: async () => ({ data: { turn_config: hoisted.turnConfig }, error: null }),
          }),
        }),
      };
    },
  }),
}));

vi.mock('@/lib/engine/membership', () => ({
  assertMember: async () => {},
  requireRole: async () => {
    if (hoisted.role !== 'gm') {
      throw new Error('Only the story owner or GM may do this.');
    }
  },
  holdsRole: async (_s: string, _u: string, allowed: readonly string[]) =>
    allowed.includes(hoisted.role),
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
  addPrivateArmedBeat,
  ArcPlanGenerationError,
  arcPlanSchema,
  armBeat,
  clearArcPlanDraft,
  currentArc,
  draftArcPlan,
  fireBeat,
  getArcPlan,
  getArcPlanDraft,
  gmPrivateArcs,
  liveArcs,
  readArcPlan,
  reviseArcPlan,
  setArcPlan,
  sharedArcs,
  stripPrivateArcDirection,
  stripPrivateArcs,
  voidBeat,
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

  it('degrades a single arc with malformed beats to that arc having no beats, keeping the plan', () => {
    const plan = readArcPlan({
      arc_plan: [
        {
          name: 'Good arc',
          summary: 'This one is fine.',
          characters: [],
          kind: 'plot',
          chaptersAway: 1,
        },
        {
          name: 'Broken-beats arc',
          summary: 'Beats are the wrong shape.',
          characters: [],
          kind: 'plot',
          chaptersAway: 2,
          beats: [{ nope: true }],
        },
      ],
    });
    expect(plan.map((arc) => arc.name)).toEqual(['Good arc', 'Broken-beats arc']);
    expect(plan[1]?.beats).toBeUndefined();
  });

  it('keeps well-formed beats and defaults their status/locked', () => {
    const plan = readArcPlan({
      arc_plan: [
        {
          name: 'SA-1',
          summary: 'The eye arc.',
          characters: ['Sammy'],
          kind: 'plot',
          chaptersAway: 0,
          active: true,
          visibility: 'gm_private',
          beats: [{ summary: 'Awakening', trigger: 'a real fight nearly kills him' }],
        },
      ],
    });
    expect(plan[0]?.visibility).toBe('gm_private');
    expect(plan[0]?.beats?.[0]).toMatchObject({ status: 'pending', locked: false });
  });
});

describe('visibility helpers', () => {
  const mixed: ArcPlan = arcPlanSchema.parse([
    { name: 'Main plot', summary: 'Shared.', characters: [], kind: 'plot', chaptersAway: 0, active: true },
    {
      name: 'SA-1',
      summary: 'Private.',
      characters: [],
      kind: 'plot',
      chaptersAway: 0,
      active: true,
      visibility: 'gm_private',
      beats: [
        { summary: 'awaken', trigger: 'near death', status: 'armed' },
        { summary: 'mangekyo', trigger: 'a death he caused', status: 'fired' },
      ],
    },
  ]);

  it('partitions by visibility without touching liveArcs', () => {
    expect(gmPrivateArcs(mixed).map((a) => a.name)).toEqual(['SA-1']);
    expect(sharedArcs(mixed).map((a) => a.name)).toEqual(['Main plot']);
    // A gm_private active arc is still live — visibility is not a live filter.
    expect(liveArcs(mixed).map((a) => a.name)).toEqual(['Main plot', 'SA-1']);
  });

  it('stripPrivateArcs drops gm_private arcs entirely', () => {
    expect(stripPrivateArcs(mixed).map((a) => a.name)).toEqual(['Main plot']);
  });

  it('stripPrivateArcDirection keeps only shared arcs and only fired beats', () => {
    const stripped = stripPrivateArcDirection(mixed);
    expect(stripped.map((a) => a.name)).toEqual(['Main plot']);

    const sharedWithBeats: ArcPlan = arcPlanSchema.parse([
      {
        name: 'Tournament',
        summary: 'Shared, with beats.',
        characters: [],
        kind: 'plot',
        chaptersAway: 0,
        active: true,
        beats: [
          { summary: 'entry', trigger: 'they sign up', status: 'fired' },
          { summary: 'twist', trigger: 'a rival cheats', status: 'armed' },
        ],
      },
    ]);
    expect(stripPrivateArcDirection(sharedWithBeats)[0]?.beats?.map((b) => b.summary)).toEqual(['entry']);
  });
});

describe('getArcPlan role views', () => {
  const stored = [
    {
      name: 'Tournament',
      summary: 'Shared arc.',
      characters: [],
      kind: 'plot',
      chaptersAway: 0,
      active: true,
      beats: [
        { summary: 'entry', trigger: 'they sign up', status: 'fired', revisionNote: 'GM note' },
        { summary: 'twist', trigger: 'a rival cheats', status: 'armed' },
        { summary: 'finale', trigger: 'the last bout', status: 'pending' },
      ],
    },
    {
      name: 'SA-1',
      summary: 'Private arc.',
      characters: [],
      kind: 'plot',
      chaptersAway: 0,
      active: true,
      visibility: 'gm_private',
      beats: [{ summary: 'awaken', trigger: 'near death', status: 'armed' }],
    },
  ];

  it('a player sees the shared arc with only its fired beat, and no private arc', async () => {
    hoisted.role = 'player';
    hoisted.turnConfig = { arc_plan: stored };
    const plan = await getArcPlan('s', 'u');
    expect(plan.map((a) => a.name)).toEqual(['Tournament']);
    expect(plan[0]?.beats?.map((b) => b.summary)).toEqual(['entry']);
    const json = JSON.stringify(plan);
    for (const secret of ['twist', 'finale', 'rival cheats', 'last bout', 'awaken', 'GM note']) {
      expect(json).not.toContain(secret);
    }
  });

  it('a player sees no beats key when nothing has fired', async () => {
    hoisted.role = 'player';
    hoisted.turnConfig = {
      arc_plan: [{ ...stored[0], beats: [{ summary: 'twist', trigger: 'x', status: 'armed' }] }],
    };
    const plan = await getArcPlan('s', 'u');
    expect('beats' in (plan[0] ?? {})).toBe(false);
  });

  it('a GM sees every arc and every beat', async () => {
    hoisted.role = 'gm';
    hoisted.turnConfig = { arc_plan: stored };
    const plan = await getArcPlan('s', 'u');
    expect(plan.map((a) => a.name)).toEqual(['Tournament', 'SA-1']);
    expect(plan[0]?.beats?.map((b) => b.status)).toEqual(['fired', 'armed', 'pending']);
    hoisted.turnConfig = {};
  });

  it('a player cannot read the unconfirmed draft', async () => {
    hoisted.role = 'player';
    hoisted.turnConfig = { arc_plan_draft: stored };
    await expect(getArcPlanDraft('s', 'u')).resolves.toBeNull();
    hoisted.role = 'gm';
    await expect(getArcPlanDraft('s', 'u')).resolves.not.toBeNull();
    hoisted.turnConfig = {};
  });
});

describe('beat lifecycle writers', () => {
  it('all reject a non-owner/GM before any write', async () => {
    hoisted.role = 'player';
    const ref = { arcName: 'SA-1', beatIndex: 0 };
    await expect(armBeat('s', 'u', ref, 'x')).rejects.toThrow();
    await expect(fireBeat('s', 'u', ref)).rejects.toThrow();
    await expect(voidBeat('s', 'u', ref, 'x')).rejects.toThrow();
    await expect(addPrivateArmedBeat('s', 'u', 'Sammy', { summary: 'a', trigger: 'b' })).rejects.toThrow();
  });

  it('armBeat rejects an unknown arc', async () => {
    hoisted.role = 'gm';
    // The supabase mock returns turn_config: {} → an empty plan.
    await expect(
      armBeat('s', 'u', { arcName: 'nope', beatIndex: 0 }, 'armed by check'),
    ).rejects.toThrow(/no arc named/i);
  });
});

describe('persistArcPlan callers pass source and editor to apply_arc_plan_edit', () => {
  const arc = (beats: unknown[]) => [
    {
      name: 'SA-1',
      summary: 's',
      characters: ['Aya'],
      kind: 'plot',
      chaptersAway: 0,
      active: true,
      visibility: 'gm_private',
      beats,
    },
  ];
  const ref = { arcName: 'SA-1', beatIndex: 0 };

  function lastArgs() {
    expect(hoisted.rpcCalls).toHaveLength(1);
    const call = hoisted.rpcCalls[0]!;
    expect(call.fn).toBe('apply_arc_plan_edit');
    return call.args;
  }

  it('setArcPlan: gm, the user, and the parsed plan only', async () => {
    hoisted.role = 'gm';
    hoisted.rpcCalls = [];
    await setArcPlan('s1', 'u1', arc([]));
    const args = lastArgs();
    expect(args).toMatchObject({ p_story_id: 's1', p_user_id: 'u1', p_source: 'gm' });
    expect((args.p_plan as { name: string }[]).map((a) => a.name)).toEqual(['SA-1']);
    expect(Object.keys(args).sort()).toEqual(['p_plan', 'p_source', 'p_story_id', 'p_user_id']);
  });

  it('fireBeat and voidBeat: gm', async () => {
    hoisted.role = 'gm';
    hoisted.turnConfig = { arc_plan: arc([{ summary: 'b', trigger: 't', status: 'armed' }]) };
    hoisted.rpcCalls = [];
    await fireBeat('s1', 'u1', ref);
    expect(lastArgs()).toMatchObject({ p_user_id: 'u1', p_source: 'gm' });
    hoisted.rpcCalls = [];
    await voidBeat('s1', 'u1', ref, 'no longer fits');
    expect(lastArgs()).toMatchObject({ p_user_id: 'u1', p_source: 'gm' });
    hoisted.turnConfig = {};
  });

  it('armBeat (the beat-check path): beat_check, with the user passed in', async () => {
    hoisted.role = 'gm';
    hoisted.turnConfig = { arc_plan: arc([{ summary: 'b', trigger: 't', status: 'pending' }]) };
    hoisted.rpcCalls = [];
    await armBeat('s1', 'owner-1', ref, 'armed by check');
    expect(lastArgs()).toMatchObject({ p_user_id: 'owner-1', p_source: 'beat_check' });
    hoisted.turnConfig = {};
  });

  it('addPrivateArmedBeat: story_creation (existing arc and new arc)', async () => {
    hoisted.role = 'gm';
    hoisted.turnConfig = { arc_plan: arc([]) };
    hoisted.rpcCalls = [];
    await addPrivateArmedBeat('s1', 'u1', 'SA-1', { summary: 'a', trigger: 'b' });
    expect(lastArgs()).toMatchObject({ p_user_id: 'u1', p_source: 'story_creation' });
    hoisted.rpcCalls = [];
    await addPrivateArmedBeat('s1', 'u1', 'Sammy', { summary: 'a', trigger: 'b' });
    expect(lastArgs()).toMatchObject({ p_user_id: 'u1', p_source: 'story_creation' });
    hoisted.turnConfig = {};
  });

  it('a player is refused before any RPC call', async () => {
    hoisted.role = 'player';
    hoisted.rpcCalls = [];
    await expect(setArcPlan('s1', 'u1', arc([]))).rejects.toThrow();
    expect(hoisted.rpcCalls).toEqual([]);
    hoisted.role = 'gm';
  });
});

describe('unconfirmed starter arc-plan draft', () => {
  it('getArcPlanDraft returns null when nothing is stashed', async () => {
    hoisted.role = 'gm';
    // turn_config: {} in the mock → no arc_plan_draft key.
    await expect(getArcPlanDraft('s', 'u')).resolves.toBeNull();
  });

  it('clearArcPlanDraft rejects a non-owner/GM', async () => {
    hoisted.role = 'player';
    await expect(clearArcPlanDraft('s', 'u')).rejects.toThrow();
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

  it('arc planner context uses live chapters only and strips GM notes', async () => {
    hoisted.role = 'gm';
    hoisted.structured = 'ok';
    hoisted.chapterRows = [
      { turn_number: 1, prose: 'The hall was quiet.', hidden_at: null, archived_at: null, rolled_back_at: null },
      { turn_number: 2, prose: 'HIDDEN-SECRET', hidden_at: '2026-01-01', archived_at: null, rolled_back_at: null },
      { turn_number: 3, prose: 'ROLLED-BACK-SECRET', hidden_at: null, archived_at: null, rolled_back_at: '2026-01-01' },
      { turn_number: 4, prose: 'ARCHIVED-SECRET', hidden_at: null, archived_at: '2026-01-01', rolled_back_at: null },
    ];
    await draftArcPlan('story-1', 'user-1', 'go');
    const prompt = hoisted.lastCall?.userPrompt ?? '';
    expect(prompt).toContain('The hall was quiet.');
    expect(prompt).not.toContain('HIDDEN-SECRET');
    expect(prompt).not.toContain('ROLLED-BACK-SECRET');
    expect(prompt).not.toContain('ARCHIVED-SECRET');
    hoisted.chapterRows = [];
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
