import { expect, it, vi } from 'vitest';

import type { EntitySchema } from '@/lib/engine/schema';

const mocks = vi.hoisted(() => ({ propose: vi.fn(), getStory: vi.fn(), getVersion: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/ai/schema-editor-call', () => ({ proposeSchemaEdit: mocks.propose }));
vi.mock('@/lib/engine/stories', () => ({ getStory: mocks.getStory, upgradeStoryUniverseVersion: vi.fn() }));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: mocks.getVersion }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'k' }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: vi.fn() }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: vi.fn(), createClient: vi.fn() }));
import { proposeSchemaEditAction } from './schema-actions';

const SCHEMA: EntitySchema = {
  entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'rank', type: 'string' }] } },
};

it('passes the schema to schemaEditWarnings so a base-key clash is warned about', async () => {
  mocks.getStory.mockResolvedValue({ universeId: 'u', universeVersion: 1, modelConfig: {} });
  mocks.getVersion.mockResolvedValue({ entitySchema: SCHEMA });
  mocks.propose.mockResolvedValue({
    resolvedModel: 'm',
    proposal: {
      reasoning: 'add a notes number',
      operations: [{ op: 'add_field', entityType: 'hero', field: { key: 'notes', type: 'number' } }],
    },
  });
  const form = new FormData();
  form.set('request', 'add notes');
  const result = await proposeSchemaEditAction('story', { status: 'idle' }, form);
  expect(result.status).toBe('proposed');
  if (result.status === 'proposed') expect(result.warnings).toHaveLength(1);
});
