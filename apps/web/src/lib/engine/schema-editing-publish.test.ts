import { beforeEach, describe, expect, it, vi } from 'vitest';

// publishSchemaEdit must carry the previous version's dice settings forward on
// both the plain and the private-data path (dice-roll-system, B2b round 2).
process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

const state = vi.hoisted(() => ({
  previous: {} as Record<string, unknown>,
  privateContent: null as unknown,
  calls: [] as { name: string; args: Record<string, unknown> }[],
}));

vi.mock('@/lib/engine/universes', () => ({
  getUniverseVersion: async () => state.previous,
}));
vi.mock('@/lib/engine/private-universe', () => ({
  loadPrivateUniverseForEngine: async () => state.privateContent,
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      state.calls.push({ name, args });
      return { data: { version: 2 }, error: null };
    },
  }),
}));

const { publishSchemaEdit } = await import('@/lib/engine/schema-editing');

const entitySchema = { entity_types: { character: { label: 'Character', fields: [] } } };
const op = { op: 'add_field' as const, entityType: 'character', field: { key: 'backstory', type: 'text' as const, label: 'Backstory' } };
const CONFIG = { sides: 20, checks: { strength: { entityType: 'character', fieldKey: 'abilities', scale: 1, offset: 0 } } };

function previous(resolutionModel: string, resolutionConfig: Record<string, unknown>) {
  return {
    universeId: 'u1', version: 1, entitySchema, progressionModel: 'none', progressionConfig: {},
    contextPolicy: {}, canonBibleSummary: null, canonBibleRulesOnly: null, validationRules: [],
    resolutionModel, resolutionConfig, publishedAt: 'x',
  };
}

beforeEach(() => {
  state.calls = [];
  state.privateContent = null;
});

describe('publishSchemaEdit dice settings', () => {
  it('carries the model and config forward on the plain path', async () => {
    state.previous = previous('single_die', CONFIG);
    await publishSchemaEdit('u1', 'owner', 1, [op]);
    expect(state.calls[0]!.name).toBe('publish_universe_version');
    expect(state.calls[0]!.args).toMatchObject({ p_resolution_model: 'single_die', p_resolution_config: CONFIG });
  });

  it('carries the model and config forward on the private-data path', async () => {
    state.previous = previous('single_die', CONFIG);
    state.privateContent = { validation_rules: [], canon_documents: {}, canon_bible_summary: null, canon_bible_rules_only: null };
    await publishSchemaEdit('u1', 'owner', 1, [op]);
    expect(state.calls[0]!.name).toBe('save_universe_version');
    expect(state.calls[0]!.args.p_version_data).toMatchObject({ resolution_model: 'single_die', resolution_config: CONFIG });
  });

  it('a version without settings is edited to none with an empty config', async () => {
    state.previous = previous('none', {});
    await publishSchemaEdit('u1', 'owner', 1, [op]);
    expect(state.calls[0]!.args).toMatchObject({ p_resolution_model: 'none', p_resolution_config: {} });
  });
});

describe('publishSchemaEdit base fields (profile-character-library 1.7)', () => {
  const BASE = ['description', 'appearance', 'personality', 'attitudes', 'ambitions', 'backstory', 'notes'];
  const keysOf = (args: Record<string, unknown>, type: string) =>
    (args.p_entity_schema as { entity_types: Record<string, { fields: { key: string }[] }> }).entity_types[type]?.fields.map((f) => f.key);

  it('stores base fields on a legacy character type after an unrelated edit', async () => {
    state.previous = previous('none', {});
    await publishSchemaEdit('u1', 'owner', 1, [{ op: 'add_field', entityType: 'character', field: { key: 'rank', type: 'string', label: 'Rank' } }]);
    expect(keysOf(state.calls[0]!.args, 'character')).toEqual(['rank', ...BASE]);
  });

  it('stores base fields on a type newly flagged character_like in the same edit', async () => {
    state.previous = {
      ...previous('none', {}),
      entitySchema: { entity_types: { character: { label: 'Character', fields: [] }, hero: { label: 'Hero', fields: [] } } },
    };
    await publishSchemaEdit('u1', 'owner', 1, [{ op: 'set_character_like', entityType: 'hero', value: true }]);
    expect(keysOf(state.calls[0]!.args, 'hero')).toEqual(BASE);
    expect(keysOf(state.calls[0]!.args, 'character')).toEqual(BASE);
  });
});
