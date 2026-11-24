import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
});

vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/rate-limit', () => ({ assertWithinRateLimit: async () => {}, RateLimitExceededError: class extends Error {} }));
vi.mock('next/navigation', () => ({ redirect: vi.fn(() => { throw new Error('redirect'); }) }));
vi.mock('@/lib/engine/stories', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/engine/stories')>()), createStory: vi.fn() }));
vi.mock('@/lib/engine/premise', () => ({ generatePremise: vi.fn() }));
vi.mock('@/lib/engine/premise-drafts', () => ({ createPremiseDraft: vi.fn() }));

import { createStoryAction, generatePremiseAction } from './actions';
import { createStory } from '@/lib/engine/stories';
import { createPremiseDraft } from '@/lib/engine/premise-drafts';
import { generatePremise } from '@/lib/engine/premise';

beforeEach(() => vi.clearAllMocks());
describe.each([['blank story', createStoryAction], ['premise', generatePremiseAction]] as const)('%s action', (_name, action) => {
  it.each([
    ['unknown model', 'subscriptionModel', 'invalid-model', /invalid|model/i],
    ['unknown effort', 'subscriptionEffort', 'invalid-effort', /invalid|effort/i],
    ['local and subscription together', 'useLocalModelPreset', 'on', /choose either/i],
  ])('refuses %s without creating anything', async (_case, field, value, message) => {
    const form = new FormData();
    form.set('title', 'Story');
    form.set('pitch', 'A story');
    form.set('contentRating', 'teen');
    form.set('subscriptionPreset', 'on');
    form.set(field, value);
    const result = await action({ status: 'idle' }, form);
    expect(result).toMatchObject({ status: 'error', message: expect.stringMatching(message) });
    expect(createStory).not.toHaveBeenCalled();
    expect(createPremiseDraft).not.toHaveBeenCalled();
    expect(generatePremise).not.toHaveBeenCalled();
  });
});
