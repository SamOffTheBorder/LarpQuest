import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * The post-publish beat check (scheduled-beats capability).
 *
 * Collaborators are stubbed so no env / network is needed. What matters here:
 *   - zero beats ⇒ no model call, no usage row, `skipped: true`
 *   - a beat the model reports as fired is armed via `armBeat`
 *   - a model failure surfaces as `BeatCheckError` (the caller isolates it)
 */

const hoisted = vi.hoisted(() => {
  class FakeStructuredOutputError extends Error {}
  return {
    FakeStructuredOutputError,
    plan: [] as unknown[],
    structured: 'ok' as 'ok' | 'unparseable' | 'transport',
    fired: [] as { arcName: string; beatIndex: number; why: string }[],
    callCount: 0,
    usageCount: 0,
    armCalls: [] as { arcName: string; beatIndex: number; note: string }[],
  };
});

vi.mock('server-only', () => ({}));

vi.mock('@/lib/markdown/gm-notes', () => ({
  stripGmNotes: (s: string) => s,
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          single: async () =>
            table === 'chapters'
              ? { data: { prose: 'Chiyo died on the spike he could not reach.', turn_number: 36, story_id: 'story-1' }, error: null }
              : { data: { owner_id: 'owner-1', model_config: {} }, error: null },
        }),
      }),
    }),
  }),
}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key' }),
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: () => ({ assertWithinBudget: async () => {} }),
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => async () => {
    hoisted.usageCount += 1;
  },
}));

vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: hoisted.FakeStructuredOutputError,
  callStructured: async () => {
    hoisted.callCount += 1;
    hoisted.usageCount += 1; // the real recorder writes per attempt
    if (hoisted.structured === 'transport') {
      throw new Error('network down');
    }
    if (hoisted.structured === 'unparseable') {
      throw new hoisted.FakeStructuredOutputError('bad json');
    }
    return { data: { fired: hoisted.fired }, resolvedModel: 'anthropic/claude-haiku-4.5', usedFallbackModel: false };
  },
}));

vi.mock('@/lib/engine/world-authoring', () => ({
  getArcPlanForEngine: async () => hoisted.plan,
  liveArcs: (plan: { active?: boolean }[]) => plan.filter((a) => a.active === true),
  armBeat: async (_s: string, _u: string, ref: { arcName: string; beatIndex: number }, note: string) => {
    hoisted.armCalls.push({ ...ref, note });
    return hoisted.plan;
  },
}));

import { runBeatCheck, BeatCheckError } from '@/lib/engine/beat-check';

const arcWithPendingBeat = {
  name: 'SA-1',
  summary: 'The eye arc.',
  characters: ['Tamarii'],
  kind: 'plot',
  chaptersAway: 0,
  active: true,
  visibility: 'gm_private',
  beats: [
    { summary: "Tamarii's Mangekyō", trigger: 'a cell NPC dies in a fight he could not reach', status: 'pending', locked: false },
  ],
};

beforeEach(() => {
  hoisted.plan = [];
  hoisted.structured = 'ok';
  hoisted.fired = [];
  hoisted.callCount = 0;
  hoisted.usageCount = 0;
  hoisted.armCalls = [];
});

describe('runBeatCheck', () => {
  it('skips entirely — no model call, no usage — when no live arc has a pending/armed beat', async () => {
    hoisted.plan = [
      { name: 'A', summary: 's', characters: [], kind: 'plot', chaptersAway: 0, active: true, visibility: 'shared' },
    ];

    const outcome = await runBeatCheck('story-1', 'chapter-1');

    expect(outcome).toEqual({ skipped: true, armed: [] });
    expect(hoisted.callCount).toBe(0);
    expect(hoisted.usageCount).toBe(0);
  });

  it('arms a beat the model reports as fired, addressed by the real arc/index', async () => {
    hoisted.plan = [arcWithPendingBeat];
    hoisted.fired = [{ arcName: 'SA-1', beatIndex: 0, why: 'Chiyo is impaled and dies in the chapter.' }];

    const outcome = await runBeatCheck('story-1', 'chapter-1');

    expect(hoisted.callCount).toBe(1);
    expect(hoisted.armCalls).toEqual([
      { arcName: 'SA-1', beatIndex: 0, note: expect.stringContaining('armed by beat check at chapter 36') },
    ]);
    expect(outcome.skipped).toBe(false);
    expect(outcome.armed).toEqual([
      { arcName: 'SA-1', beatIndex: 0, summary: "Tamarii's Mangekyō", why: 'Chiyo is impaled and dies in the chapter.' },
    ]);
  });

  it('ignores a hallucinated arc/index the model returns', async () => {
    hoisted.plan = [arcWithPendingBeat];
    hoisted.fired = [{ arcName: 'Nonexistent', beatIndex: 4, why: 'made up' }];

    const outcome = await runBeatCheck('story-1', 'chapter-1');

    expect(hoisted.armCalls).toEqual([]);
    expect(outcome.armed).toEqual([]);
  });

  it('raises BeatCheckError on unparseable model output', async () => {
    hoisted.plan = [arcWithPendingBeat];
    hoisted.structured = 'unparseable';

    await expect(runBeatCheck('story-1', 'chapter-1')).rejects.toBeInstanceOf(BeatCheckError);
    // A usage row was still written for the billed attempt.
    expect(hoisted.usageCount).toBeGreaterThan(0);
  });

  it('propagates a transport error unchanged (the caller isolates it)', async () => {
    hoisted.plan = [arcWithPendingBeat];
    hoisted.structured = 'transport';

    await expect(runBeatCheck('story-1', 'chapter-1')).rejects.toThrow('network down');
  });
});
