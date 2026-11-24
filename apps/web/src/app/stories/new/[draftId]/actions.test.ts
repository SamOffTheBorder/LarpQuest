import { beforeEach, expect, it, vi } from 'vitest';
import { allFreeOpenRouterModelConfig } from '@/lib/ai/roles';

const state = vi.hoisted(() => ({ row: {} as Record<string, unknown>, generated: [] as unknown[] }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'owner' }) }));
vi.mock('@/lib/rate-limit', () => ({ assertWithinRateLimit: async () => {}, RateLimitExceededError: class extends Error {} }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({ redirect: vi.fn() }));
vi.mock('@/lib/engine/premise', () => ({ generatePremise: async () => { state.generated.push(structuredClone(state.row.input)); } }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({ from: () => {
  const chain = { select: () => chain, eq: () => chain, update: (patch: Record<string, unknown>) => { Object.assign(state.row, JSON.parse(JSON.stringify(patch))); return chain; }, maybeSingle: async () => ({ data: state.row, error: null }) };
  return chain;
} }) }));

import { retryGenerateLocalAction, retryGenerateFreeOpenRouterAction } from './actions';
beforeEach(() => { state.generated = []; });
it.each([{}, { model: 'opus', effort: 'high' }])('switches subscription %o to local and retries', async (subscriptionChoice) => {
  state.row = { id: 'draft', owner_id: 'owner', status: 'draft', premise: {}, input: { pitch: 'A story', contentRating: 'teen', subscriptionChoice, modelConfig: {} } };
  expect(await retryGenerateLocalAction('draft', { status: 'idle' })).toEqual({ status: 'idle' });
  expect(state.generated).toHaveLength(1);
  expect(state.generated[0]).toMatchObject({ useLocalModelPreset: true, modelConfig: {} });
  expect(state.row.input).not.toHaveProperty('subscriptionChoice');
});
it.each([{}, { model: 'opus', effort: 'high' }])('switches subscription %o to free OpenRouter and retries', async (subscriptionChoice) => {
  state.row = { id: 'draft', owner_id: 'owner', status: 'draft', premise: {}, input: { pitch: 'A story', contentRating: 'teen', subscriptionChoice, modelConfig: {} } };
  expect(await retryGenerateFreeOpenRouterAction('draft', { status: 'idle' })).toEqual({ status: 'idle' });
  expect(state.generated).toHaveLength(1);
  expect(state.generated[0]).toMatchObject({ useLocalModelPreset: false, modelConfig: allFreeOpenRouterModelConfig() });
  expect(state.row.input).not.toHaveProperty('subscriptionChoice');
});
