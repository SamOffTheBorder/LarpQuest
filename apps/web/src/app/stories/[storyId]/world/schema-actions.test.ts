import { expect, it, vi } from 'vitest';
import { EXPERIMENTAL_MODELS } from '@/lib/ai/roles';
const mocks = vi.hoisted(() => ({ propose: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/ai/schema-editor-call', () => ({ proposeSchemaEdit: mocks.propose }));
vi.mock('@/lib/engine/stories', () => ({ getStory: vi.fn() }));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: vi.fn() }));
vi.mock('@/lib/engine/schema-editing', () => ({ SchemaEditError: class extends Error {} }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: vi.fn() }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: vi.fn() }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: vi.fn() }));
import { proposeSchemaEditAction } from './schema-actions';
it('rejects an experimental schema editor override before calling the model service', async () => {
  const form = new FormData(); form.set('request', 'edit'); form.set('model', EXPERIMENTAL_MODELS[0].id);
  const result = await proposeSchemaEditAction('story', { status: 'idle' }, form);
  expect(result.status).toBe('error'); if (result.status === 'error') expect(result.message).toMatch(/experimental.*role/i);
  expect(mocks.propose).not.toHaveBeenCalled();
});
