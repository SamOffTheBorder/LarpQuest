import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ owner: 'owner', input: { name: 'World', modelPreset: 'claude', subscriptionChoice: { model: 'opus', effort: 'high' } } as Record<string, unknown>, saved: undefined as unknown }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'owner' }) }));
vi.mock('@/lib/rate-limit', () => ({ assertWithinRateLimit: async () => {}, RateLimitExceededError: class extends Error {} }));
vi.mock('@/lib/ai/openrouter-models', () => ({ listFreeModels: async () => [] }));
vi.mock('@/lib/ai/ollama-models', () => ({ listLocalModels: async () => [] }));
vi.mock('@/lib/engine/universes', () => ({ listPinnableUniverses: async () => [] }));
vi.mock('@/lib/research/drafts', () => ({ getDraft: vi.fn(async (_id: string, user: string) => { if (state.owner !== user) throw new Error('not found'); return { input: state.input }; }) }));
vi.mock('@/lib/engine/stories', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/engine/stories')>()), createStory: vi.fn() }));
vi.mock('@/lib/engine/premise-drafts', () => ({ createPremiseDraft: async (_user: string, input: unknown) => { state.saved = input; return { id: 'premise' }; } }));
vi.mock('@/lib/engine/premise', () => ({ generatePremise: async () => {} }));
vi.mock('next/navigation', () => ({ redirect: () => { throw new Error('redirect'); } }));
vi.mock('@/app/stories/[storyId]/role-model-picker', () => ({ RoleModelPicker: () => null }));
vi.mock('@/app/stories/[storyId]/tier-model-picker', () => ({ TierModelPicker: () => null }));
vi.mock('@/components/free-model-role-guide', () => ({ FreeModelRoleGuide: () => null }));
vi.hoisted(() => { process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000'; process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co'; process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test'; });
import NewStoryPage from './page';
import { generatePremiseAction } from './actions';
import { getDraft } from '@/lib/research/drafts';
const id = '123e4567-e89b-42d3-a456-426614174000';
beforeEach(() => { state.owner = 'owner'; state.input = { name: 'World', modelPreset: 'claude', subscriptionChoice: { model: 'opus', effort: 'high' } }; state.saved = undefined; vi.clearAllMocks(); });
it('loads the owned draft and submits its subscription while more options remain closed', async () => {
  const element = await NewStoryPage({ searchParams: Promise.resolve({ researchDraftId: id }) });
  const html = renderToStaticMarkup(element);
  expect(getDraft).toHaveBeenCalledWith(id, 'owner');
  const form = new FormData();
  for (const match of html.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(match[0])?.[1]; const value = /value="([^"]*)"/.exec(match[0])?.[1];
    if (name && value !== undefined) form.set(name, value);
  }
  form.set('pitch', 'A story'); form.set('contentRating', 'teen');
  await expect(generatePremiseAction({ status: 'idle' }, form)).rejects.toThrow('redirect');
  expect(state.saved).toMatchObject({ useLocalModelPreset: false, subscriptionChoice: { model: 'opus', effort: 'high' } });
});
it('ignores another owner draft', async () => {
  state.owner = 'other'; const html = renderToStaticMarkup(await NewStoryPage({ searchParams: Promise.resolve({ researchDraftId: id }) }));
  expect(html).not.toContain('name="subscriptionPreset"');
});
it('ignores a malformed id without a draft lookup', async () => {
  const html = renderToStaticMarkup(await NewStoryPage({ searchParams: Promise.resolve({ researchDraftId: 'bad' }) }));
  expect(getDraft).not.toHaveBeenCalled(); expect(html).not.toContain('name="subscriptionPreset"');
});

it.each(['local', 'hosted'])('preserves the stored %s preset with options closed', async (modelPreset) => {
  state.input = { name: 'World', modelPreset };
  const html = renderToStaticMarkup(await NewStoryPage({ searchParams: Promise.resolve({ researchDraftId: id }) }));
  expect(html).toContain(`name="modelPreset" value="${modelPreset}"`);
  expect(html.includes('name="useLocalModelPreset"')).toBe(modelPreset === 'local');
  expect(html).not.toContain('name="subscriptionPreset"');
});
it('keeps the original closed form when no draft id is supplied', async () => {
  const html = renderToStaticMarkup(await NewStoryPage({ searchParams: Promise.resolve({}) }));
  expect(html).toContain('aria-expanded="false">\u25b8 More options</button><div class="flex flex-wrap items-center gap-2"><button type="submit"');
  expect(getDraft).not.toHaveBeenCalled();
  expect(html).not.toContain('name="modelPreset"');
  expect(html).not.toContain('name="useLocalModelPreset"');
  expect(html).not.toContain('name="subscriptionPreset"');
});
