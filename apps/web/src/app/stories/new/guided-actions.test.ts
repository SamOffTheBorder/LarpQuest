import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ rows: [] as unknown[], rpc: [] as unknown[], refused: false, drafts: 0 }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/rate-limit', () => ({ assertWithinRateLimit: async () => {}, RateLimitExceededError: class extends Error {} }));
vi.mock('@/lib/ai/api-key', () => ({ resolvePlatformApiKey: () => ({ key: 'test' }) }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect'); } }));
vi.mock('@/lib/research/drafts', () => ({ createDraft: async () => { state.drafts++; return { id: 'draft' }; } }));
vi.mock('@/lib/ai/world-pitch-call', () => ({ readWorldPitch: async (deps: { usage: { record: (entry: unknown) => Promise<void> }, budget: { assertWithinBudget: () => Promise<void> } }) => {
  await deps.budget.assertWithinBudget();
  await deps.usage.record({ role: 'world_builder', model: 'test', promptTokens: 1, completionTokens: 1, costUsd: 0, succeeded: true, usedFallbackModel: false });
  return { pitch: { universeName: 'World' } };
} }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({
  rpc: (_name: string, args: unknown) => { state.rpc.push(args); return { single: async () => ({ data: { story_spend_usd: 0, user_spend_usd: state.refused ? 10 : 0 }, error: null }) }; },
  from: (table: string) => ({
    insert: async (row: unknown) => { state.rows.push(row); return { error: null }; },
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { spend_cap_usd: 5 }, error: null }) }) }),
  }),
}) }));

import { startGuidedWorldAction } from './guided-actions';
beforeEach(() => { state.rows = []; state.rpc = []; state.refused = false; state.drafts = 0; });
function form() { const f = new FormData(); f.set('pitch', 'A world'); return f; }
it('attributes usage and budget to the user without a story', async () => {
  await expect(startGuidedWorldAction({ status: 'idle' }, form())).rejects.toThrow('redirect');
  expect(state.rpc).toContainEqual({ target_story_id: null, target_user_id: 'user' });
  expect(state.rows[0]).toMatchObject({ story_id: null, user_id: 'user', role: 'world_builder' });
});
it('returns the budget refusal and creates no draft', async () => {
  state.refused = true;
  const result = await startGuidedWorldAction({ status: 'idle' }, form());
  expect(result.status).toBe('error');
  expect(result).toHaveProperty('message', expect.stringMatching(/cap/i));
  expect(state.drafts).toBe(0);
});

it.each([['subscriptionModel', 'bogus'], ['subscriptionEffort', 'bogus']])('refuses invalid %s in the server action', async (field, value) => {
  const f = form(); f.set('subscriptionPreset', 'on'); f.set(field, value);
  expect((await startGuidedWorldAction({ status: 'idle' }, f)).status).toBe('error');
  expect(state.drafts).toBe(0);
});
it('refuses local and subscription together', async () => {
  const f = form(); f.set('subscriptionPreset', 'on'); f.set('useLocalModelPreset', 'on');
  expect(await startGuidedWorldAction({ status: 'idle' }, f)).toMatchObject({ status: 'error', message: expect.stringMatching(/either/i) });
});
