import { expect, it, vi } from 'vitest';
import { EXPERIMENTAL_MODELS } from '@/lib/ai/roles';
const mocks = vi.hoisted(() => ({ call: vi.fn(), story: vi.fn(async () => ({ modelConfig: {}, universeId: null, universeVersion: null })) }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: vi.fn() }));
vi.mock('@/lib/engine/stories', () => ({ getStory: mocks.story }));
vi.mock('@/lib/engine/entities', () => ({ getEntity: async () => ({ type: 'person', name: 'A', data: {} }) }));
vi.mock('@/lib/engine/entity-images', () => ({ listEntityImages: async () => [] }));
vi.mock('@/lib/ai/gateway', () => ({ callStructured: mocks.call }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'test' }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: vi.fn() }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: vi.fn() }));
import { draftCharacterWithAiAction } from './actions';
it('rejects an experimental character draft override before calling the model', async () => {
  const form = new FormData(); form.set('request', 'draft'); form.set('model', EXPERIMENTAL_MODELS[0].id);
  const result = await draftCharacterWithAiAction('story', 'entity', { status: 'idle' }, form);
  expect(result.status).toBe('error'); expect(result.message).toMatch(/experimental.*role/i); expect(mocks.call).not.toHaveBeenCalled();
});
