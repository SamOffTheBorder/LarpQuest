import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ role: 'owner' as string | null, reads: [] as string[], rows: [] as unknown[], calls: 0, budget: { assertWithinBudget: async () => {} }, createBudget: vi.fn(), passedBudget: undefined as unknown }));
vi.mock('@/lib/ai/gateway', () => ({ streamNarration: async (deps: { usage: { record: (entry: unknown) => Promise<void> }; budget: unknown }) => {
  state.calls++;
  state.passedBudget = deps.budget;
  await deps.usage.record({ role: 'narrator', model: 'test', promptTokens: 1, completionTokens: 2, costUsd: 0.1, succeeded: true, usedFallbackModel: false });
  return { prose: 'baseline' };
} }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'test' }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: state.createBudget.mockReturnValue(state.budget) }));
vi.mock('@/lib/engine/turn-modes', () => ({ resolveTurnMode: () => ({ systemPrompt: () => 'system' }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({ from: (table: string) => {
  state.reads.push(table);
  const chain = {
    select: () => chain, eq: () => chain, lte: () => chain,
    maybeSingle: async () => ({ data: state.role === null ? null : { role: state.role, user_id: 'user' }, error: null }),
    single: async () => ({ data: { title: 'Story', model_config: {}, content_rating: 'safe', conflict_policy: 'standard' }, error: null }),
    order: async () => ({ data: [{ turn_number: 1, prose: 'real', turn_mode: 'test' }], error: null }),
    then: (resolve: (value: unknown) => void) => resolve({ data: [], error: null }),
    insert: async (row: unknown) => { state.rows.push(row); return { error: null }; },
  };
  return chain;
} }) }));

import { generateBaseline } from './baseline';

beforeEach(() => { state.role = 'owner'; state.reads = []; state.rows = []; state.calls = 0; state.createBudget.mockClear(); state.passedBudget = undefined; });

it('records the owner’s comparison against the story and acting user', async () => {
  expect(await generateBaseline('story', 'user', 1)).toMatchObject({ baselineProse: 'baseline', realProse: 'real' });
  expect(state.rows).toHaveLength(1);
  expect(state.rows[0]).toMatchObject({ story_id: 'story', user_id: 'user', role: 'narrator' });
  expect(state.createBudget).toHaveBeenCalledWith('story', 'user');
  expect(state.passedBudget).toBe(state.budget);
});

it.each(['player', 'gm', 'spectator', null])('refuses role %s before reading chapters or calling the model', async (role) => {
  state.role = role;
  await expect(generateBaseline('story', 'user', 1)).rejects.toThrow();
  expect(state.reads).not.toContain('chapters');
  expect(state.reads).not.toContain('submissions');
  expect(state.calls).toBe(0);
});
