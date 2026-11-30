import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { withBaseFields } from '@/lib/engine/base-fields';
import type { EntitySchema } from '@/lib/engine/schema';

/**
 * Universe/version persistence against a fake database.
 *
 * The invariant under test is universe-versioning's core promise: publishing
 * a new version never mutates an existing one, and an unregistered
 * progression model is rejected before any row is written.
 */

const state = vi.hoisted(() => ({
  calls: [] as { name: string; args: Record<string, unknown> }[],
  universes: new Map<string, Record<string, unknown>>(),
  privateVersions: new Map<string, Record<string, unknown>>(),
  versions: new Map<string, Record<string, unknown>>(),
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key' }),
  clientEnv: {},
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => ({ record: async () => {} }),
  nullUsageRecorder: { record: async () => {} },
}));

vi.mock('@/lib/ai/gateway', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/gateway')>('@/lib/ai/gateway');

  return {
    ...actual,
    callStructured: vi.fn(async (
      deps: { usage: { record: (entry: unknown) => Promise<void> } },
      args: { role: string; systemPrompt: string },
    ) => {
      await deps.usage.record({ role: args.role, succeeded: true });

      if (args.systemPrompt.includes('rules')) {
        return { data: { rules: ['Magic requires a cost.'] }, resolvedModel: 'm', usedFallbackModel: false };
      }

      return { data: { summary: 'A condensed canon summary.' }, resolvedModel: 'm', usedFallbackModel: false };
    }),
  };
});

vi.mock('@/lib/supabase/server', () => {
  function versionsForUniverse(universeId: string) {
    return [...state.versions.values()].filter((row) => row.universe_id === universeId);
  }

  function from(table: string) {
    const builder = {
      _filters: {} as Record<string, unknown>,
      _order: null as { column: string; ascending: boolean } | null,
      _limit: null as number | null,
      _columns: "*",
      select(columns: string) {
        builder._columns = columns;
        return builder;
      },
      eq(column: string, value: unknown) {
        builder._filters[column] = value;
        return builder;
      },
      order(column: string, opts: { ascending: boolean }) {
        builder._order = { column, ascending: opts.ascending };
        return builder;
      },
      limit(n: number) {
        builder._limit = n;
        return builder;
      },
      async maybeSingle() {
        if (table === 'universe_version_private') {
          return { data: state.privateVersions.get(`${builder._filters.universe_id}-v${builder._filters.version}`) ?? null, error: null };
        }
        if (table === 'universes') {
          const row = state.universes.get(builder._filters.id as string) ?? null;
          return { data: row, error: null };
        }

        if (table === 'universe_versions') {
          let rows = versionsForUniverse(builder._filters.universe_id as string);

          if (builder._filters.version !== undefined) {
            rows = rows.filter((row) => row.version === builder._filters.version);
          }

          if (builder._order?.column === 'version' && builder._order.ascending === false) {
            rows = [...rows].sort((a, b) => (b.version as number) - (a.version as number));
          }

          if (builder._limit !== null) {
            rows = rows.slice(0, builder._limit);
          }

          const row = rows[0];
          return { data: row && builder._columns !== "*" ? Object.fromEntries(builder._columns.split(",").map(key => key.trim()).filter(key => key in row).map(key => [key, row[key]])) : row ?? null, error: null };
        }

        return { data: null, error: null };
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      rpc(name: string, args: Record<string, unknown>) {
        state.calls.push({ name, args });
        if (name === 'load_private_universe_for_owner') {
          const ownerMatches = state.universes.get(args.p_universe_id as string)?.owner_id === args.p_owner_id;
          return { maybeSingle: async () => ({
            data: ownerMatches ? state.privateVersions.get(`${args.p_universe_id}-v${args.p_version}`) ?? null : null,
            error: null,
          }) };
        }
        const privateData = name === 'save_universe_version' ? args.p_private_data as Record<string, unknown> : null;
        if (privateData) {
          name = args.p_universe_id === null ? 'create_universe_with_version' : 'publish_universe_version';
          args = { ...args, ...Object.fromEntries(Object.entries(args.p_version_data as Record<string, unknown>).map(([key, value]) => [`p_${key}`, value])) };
        }
        if (name === 'create_universe_with_version') {
          const universeId = `universe-${state.universes.size + 1}`;
          state.universes.set(universeId, {
            id: universeId,
            owner_id: args.p_owner_id,
            name: args.p_name,
            created_at: '2026-08-17T00:00:00Z',
          });

          const versionId = `${universeId}-v1`;
          const row = {
            id: versionId,
            universe_id: universeId,
            version: 1,
            entity_schema: args.p_entity_schema,
            progression_model: args.p_progression_model,
            progression_config: args.p_progression_config,
            context_policy: args.p_context_policy,
            canon_bible_summary: args.p_canon_bible_summary,
            canon_bible_rules_only: args.p_canon_bible_rules_only,
            validation_rules: args.p_validation_rules ?? [],
            resolution_model: args.p_resolution_model ?? 'none',
            resolution_config: args.p_resolution_config ?? {},
            published_at: '2026-08-17T00:00:00Z',
          };
          state.versions.set(versionId, row);
          if (privateData) state.privateVersions.set(versionId, privateData);
          return { data: row, error: null };
        }

        if (name === 'publish_universe_version') {
          const universeId = args.p_universe_id as string;
          const universe = state.universes.get(universeId);

          if (universe === undefined || universe.owner_id !== args.p_owner_id) {
            return { data: null, error: { message: 'not owned' } };
          }

          const existing = versionsForUniverse(universeId);
          const nextVersion = existing.length === 0
            ? 1
            : Math.max(...existing.map((row) => row.version as number)) + 1;

          const versionId = `${universeId}-v${nextVersion}`;
          const row = {
            id: versionId,
            universe_id: universeId,
            version: nextVersion,
            entity_schema: args.p_entity_schema,
            progression_model: args.p_progression_model,
            progression_config: args.p_progression_config,
            context_policy: args.p_context_policy,
            canon_bible_summary: args.p_canon_bible_summary,
            canon_bible_rules_only: args.p_canon_bible_rules_only,
            validation_rules: args.p_validation_rules ?? [],
            resolution_model: args.p_resolution_model ?? 'none',
            resolution_config: args.p_resolution_config ?? {},
            published_at: '2026-08-17T01:00:00Z',
          };
          state.versions.set(versionId, row);
          if (privateData) state.privateVersions.set(versionId, privateData);
          return { data: row, error: null };
        }

        return { data: null, error: null };
      },
    }),
    createClient: async () => ({}),
  };
});

const testUsage = { record: async () => {} };
const OWNER = 'owner-1';

const POWER_SCHEMA = {
  entity_types: {
    character: {
      label: 'Character',
      fields: [{ key: 'abilities', type: 'capability_list' as const }],
    },
  },
};

beforeEach(() => {
  state.universes.clear();
  state.versions.clear();
  state.privateVersions.clear();
  vi.clearAllMocks();
  state.calls = [];
});

describe('createUniverse', () => {
  it('creates a universe and its first published version', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');

    const version = await createUniverse(OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
    }, testUsage);

    expect(version.version).toBe(1);
    expect(version.progressionModel).toBe('ability_unlock');
  });

  it('rejects an unregistered progression model before writing anything', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');

    await expect(
      createUniverse(OWNER, {
        name: 'Bad Universe',
        entitySchema: POWER_SCHEMA,
        progressionModel: 'numeric_scaling',
        progressionConfig: {},
      }, testUsage),
    ).rejects.toThrow(/numeric_scaling/);

    expect(state.universes.size).toBe(0);
  });
});

describe('publishUniverseVersion', () => {
  it('appends a new version without changing the prior one', async () => {
    const { createUniverse, publishUniverseVersion, getUniverseVersion } = await import(
      '@/lib/engine/universes'
    );

    const v1 = await createUniverse(OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
    }, testUsage);

    const updatedSchema = {
      entity_types: {
        character: {
          label: 'Character',
          fields: [
            { key: 'abilities', type: 'capability_list' as const },
            { key: 'powerLevel', type: 'number' as const },
          ],
        },
      },
    };

    const v2 = await publishUniverseVersion(v1.universeId, OWNER, {
      name: 'Ashfall Legion',
      entitySchema: updatedSchema,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
    }, testUsage);

    expect(v2.version).toBe(2);

    const stillV1 = await getUniverseVersion(v1.universeId, 1);
    // Stored schemas read back with the base character fields merged in.
    expect(stillV1.entitySchema).toEqual(withBaseFields(POWER_SCHEMA, 'stored').schema);
  });
});

describe('getLatestUniverseVersion', () => {
  it('returns the highest published version', async () => {
    const { createUniverse, publishUniverseVersion, getLatestUniverseVersion } = await import(
      '@/lib/engine/universes'
    );

    const v1 = await createUniverse(OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
    }, testUsage);

    await publishUniverseVersion(v1.universeId, OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
      resolutionModel: 'single_die',
      resolutionConfig: { sides: 20, checks: { strength: { entityType: 'character', fieldKey: 'abilities', scale: 1, offset: 0 } } },
    }, testUsage);

    const latest = await getLatestUniverseVersion(v1.universeId);
    expect(latest.version).toBe(2);
    expect(latest.resolutionModel).toBe('single_die');
    expect(latest.resolutionConfig).toMatchObject({ sides: 20, checks: { strength: { entityType: 'character', fieldKey: 'abilities', scale: 1, offset: 0 } } });
  });
});

describe('dice settings on universe versions', () => {
  const DICE_CONFIG = {
    sides: 20,
    checks: { strength: { entityType: 'character', fieldKey: 'abilities', scale: 1, offset: 0 } },
  };
  const base = { name: 'Dice Universe', entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', progressionConfig: {} };

  it('defaults to none with an empty config', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');
    const v = await createUniverse(OWNER, base, testUsage);
    expect(v.resolutionModel).toBe('none');
    expect(v.resolutionConfig).toEqual({});
  });

  it('validates, normalizes and stores the settings on create and publish', async () => {
    const { createUniverse, publishUniverseVersion, getUniverseVersion } = await import('@/lib/engine/universes');
    const v1 = await createUniverse(OWNER, { ...base, resolutionModel: 'single_die', resolutionConfig: DICE_CONFIG }, testUsage);
    expect(v1.resolutionModel).toBe('single_die');
    expect(v1.resolutionConfig).toMatchObject({ sides: 20, partialMargin: 2, naturalCriticals: true });
    const v2 = await publishUniverseVersion(v1.universeId, OWNER, { ...base, resolutionModel: 'single_die', resolutionConfig: DICE_CONFIG }, testUsage);
    expect(v2.resolutionModel).toBe('single_die');
    expect(state.calls.at(-1)).toMatchObject({ name: 'publish_universe_version', args: { p_resolution_model: 'single_die', p_resolution_config: expect.objectContaining(DICE_CONFIG) } });
    const again = await getUniverseVersion(v1.universeId, 1);
    expect(again.resolutionModel).toBe('single_die');
    expect(again.resolutionConfig).toMatchObject(DICE_CONFIG);
  });

  it('passes the settings through the private-canon wrapper', async () => {
    const { createUniverse, publishUniverseVersion } = await import('@/lib/engine/universes');
    const rule = { id: 'r', audience: 'gm' };
    const v1 = await createUniverse(OWNER, { ...base, validationRules: [rule], resolutionModel: 'single_die', resolutionConfig: DICE_CONFIG }, testUsage);
    expect(v1.resolutionModel).toBe('single_die');
    const v2 = await publishUniverseVersion(v1.universeId, OWNER, { ...base, validationRules: [rule], resolutionModel: 'single_die', resolutionConfig: DICE_CONFIG }, testUsage);
    expect(v2.resolutionModel).toBe('single_die');
  });

  it.each(['create', 'publish'] as const)('rejects invalid settings before canon compression or RPC on %s', async operation => {
    const { createUniverse, publishUniverseVersion } = await import('@/lib/engine/universes');
    const { ResolutionConfigurationError } = await import('@/lib/engine/resolution-models');
    const { callStructured } = await import('@/lib/ai/gateway');
    const v1 = operation === 'publish' ? await createUniverse(OWNER, base, testUsage) : null;
    state.calls = []; vi.mocked(callStructured).mockClear();
    const withCanon = { ...base, canonBible: { text: 'Public canon.' }, privateCanonBible: { text: 'Private canon.' } };
    for (const invalid of [{ resolutionModel: 'nope' }, { resolutionModel: 'single_die', resolutionConfig: { sides: 1 } }]) {
      const input = { ...withCanon, ...invalid };
      const action = operation === 'create' ? createUniverse(OWNER, input, testUsage) : publishUniverseVersion(v1!.universeId, OWNER, input, testUsage);
      await expect(action).rejects.toBeInstanceOf(ResolutionConfigurationError);
      expect(state.calls).toHaveLength(0);
      expect(callStructured).not.toHaveBeenCalled();
    }
  });
});

describe('context policy and canon compression (Phase 4)', () => {
  it('rejects either canon audience without a real recorder on create and publish', async () => {
    const { createUniverse, publishUniverseVersion, MissingCanonUsageRecorderError } = await import('@/lib/engine/universes');
    const base = { name: 'Recorder fixture', entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', progressionConfig: {} };
    const version = await createUniverse(OWNER, base, testUsage);
    for (const input of [{ ...base, canonBible: { text: 'public' } }, { ...base, privateCanonBible: { text: 'private' } }]) {
      await expect(createUniverse(OWNER, input)).rejects.toBeInstanceOf(MissingCanonUsageRecorderError);
      await expect(publishUniverseVersion(version.universeId, OWNER, input)).rejects.toBeInstanceOf(MissingCanonUsageRecorderError);
    }
  });
  it('passes the supplied story model config to both summarizer calls', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');
    const { callStructured } = await import('@/lib/ai/gateway');
    const { localModelConfig } = await import('@/lib/ai/roles');
    const modelConfig = localModelConfig();

    await createUniverse(OWNER, {
      name: 'Local universe',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
      canonBible: { rules: ['Magic requires a cost.'] },
    }, testUsage, undefined, modelConfig);

    expect(callStructured).toHaveBeenCalledTimes(2);
    for (const [, args] of vi.mocked(callStructured).mock.calls) {
      expect(args.role).toBe('summarizer');
      expect(args.modelConfig).toBe(modelConfig);
    }
  });

  it('keeps default model resolution when no config is supplied', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');
    const { callStructured } = await import('@/lib/ai/gateway');

    await createUniverse(OWNER, {
      name: 'Default universe',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
      canonBible: { rules: ['Magic requires a cost.'] },
    }, testUsage);

    expect(callStructured).toHaveBeenCalledTimes(2);
    for (const [, args] of vi.mocked(callStructured).mock.calls) {
      expect(args.modelConfig).toBeNull();
    }
  });

  it('a published version has both compressed canon-bible variants populated when canonBible is supplied', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');

    const version = await createUniverse(
      OWNER,
      {
        name: 'Ashfall Legion',
        entitySchema: POWER_SCHEMA,
        progressionModel: 'ability_unlock',
        progressionConfig: {},
        canonBible: { rules: [{ id: 'r1', text: 'Magic requires a cost.' }] },
      },
      { record: async () => {} },
    );

    expect(version.canonBibleSummary).toEqual({ summary: 'A condensed canon summary.' });
    expect(version.canonBibleRulesOnly).toEqual({ rules: ['Magic requires a cost.'] });
  });

  it('omitting canonBible yields null compressed variants without calling the model', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');

    const version = await createUniverse(OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
    }, testUsage);

    expect(version.canonBibleSummary).toBeNull();
    expect(version.canonBibleRulesOnly).toBeNull();
  });

  it('omitting contextPolicy on input yields the documented defaults', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');
    const { DEFAULT_CONTEXT_POLICY } = await import('@/lib/memory/schemas');

    const version = await createUniverse(OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
    }, testUsage);

    expect(version.contextPolicy).toEqual(DEFAULT_CONTEXT_POLICY);
  });

  it("a version's context policy is independent of a later version's (pinning is preserved)", async () => {
    const { createUniverse, publishUniverseVersion, getUniverseVersion } = await import(
      '@/lib/engine/universes'
    );

    const v1 = await createUniverse(OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
      contextPolicy: {
        recent_chapters: 1,
        retrieved_chapters: 0,
        retrieval_bias: 'thematic',
        canon_compression: 'rules_only',
        token_budget: 10_000,
      },
    }, testUsage);

    await publishUniverseVersion(v1.universeId, OWNER, {
      name: 'Ashfall Legion',
      entitySchema: POWER_SCHEMA,
      progressionModel: 'ability_unlock',
      progressionConfig: {},
      // No contextPolicy supplied for v2 — defaults, independent of v1's.
    }, testUsage);

    const stillV1 = await getUniverseVersion(v1.universeId, 1);
    expect(stillV1.contextPolicy.retrieval_bias).toBe('thematic');

    const v2 = await getUniverseVersion(v1.universeId, 2);
    const { DEFAULT_CONTEXT_POLICY } = await import('@/lib/memory/schemas');
    expect(v2.contextPolicy).toEqual(DEFAULT_CONTEXT_POLICY);
  });
});


describe('private version writes', () => {
  it('stores private rules outside public version columns on create and publish and preserves them on schema edits', async () => {
    const { createUniverse, publishUniverseVersion } = await import('./universes');
    const { publishSchemaEdit } = await import('./schema-editing');
    const { callStructured } = await import('@/lib/ai/gateway');
    const privateRule = { id: 'private', source: 'user', severity: 'warn', visibility: 'gm', check: 'Secret rule.' };
    const input = { name: 'Visibility fixture', progressionConfig: {}, entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', canonBible: { text: 'Public canon.' }, privateCanonBible: { text: 'Secret canon.' }, validationRules: [privateRule] };
    const first = await createUniverse(OWNER, input, testUsage);
    expect(first.validationRules).toEqual([]);
    expect(state.privateVersions.get(`${first.universeId}-v1`)).toMatchObject({ validation_rules: [privateRule], canon_documents: { text: 'Secret canon.' } });
    const prompts = vi.mocked(callStructured).mock.calls.map((call) => call[1].userPrompt);
    expect(prompts).toHaveLength(4);
    expect(prompts.slice(0, 2).join(' ')).not.toContain('Secret');
    expect(prompts.slice(2).join(' ')).toContain('Secret canon.');
    const second = await publishUniverseVersion(first.universeId, OWNER, input, testUsage);
    expect(second.validationRules).toEqual([]);
    expect(state.privateVersions.get(`${first.universeId}-v2`)?.validation_rules).toEqual([privateRule]);
    vi.mocked(callStructured).mockClear();
    const third = await publishSchemaEdit(first.universeId, OWNER, 2, [{ op: 'add_field', entityType: 'character', field: { key: 'note', label: 'Note', type: 'text' } }]);
    expect(third.validationRules).toEqual([]);
    expect(state.privateVersions.get(`${first.universeId}-v3`)).toEqual(state.privateVersions.get(`${first.universeId}-v2`));
    expect(callStructured).not.toHaveBeenCalled();
  });
});

describe('canon compression mode (task 9.6)', () => {
  type CallArgs = { role: string; systemPrompt: string; userPrompt: string; modelConfig: unknown };
  type Behaviour = (kind: 'combined' | 'summary' | 'rules', prompt: string) => unknown;
  const PUBLIC_SENTINEL = 'PUBLIC-SENTINEL-7f3a';
  const PRIVATE_SENTINEL = 'PRIVATE-SENTINEL-91bc';
  const publicBible = { rules: [PUBLIC_SENTINEL] };
  const privateBible = { secrets: [PRIVATE_SENTINEL] };
  const combinedConfig = { passes: { canon: 'combined' as const } };

  const base = {
    name: 'Compression universe',
    entitySchema: POWER_SCHEMA,
    progressionModel: 'ability_unlock',
    progressionConfig: {},
  };

  let defaultImpl: unknown;

  async function gateway() {
    return import('@/lib/ai/gateway');
  }

  async function setBehaviour(behaviour: Behaviour) {
    const { callStructured, StructuredOutputError } = await gateway();
    defaultImpl = vi.mocked(callStructured).getMockImplementation();
    vi.mocked(callStructured).mockImplementation((async (deps: { usage: { record: (e: unknown) => Promise<void> } }, args: CallArgs) => {
      await deps.usage.record({ role: args.role, succeeded: true });
      const kind = args.systemPrompt.includes('Produce two things')
        ? 'combined'
        : args.systemPrompt.includes('extracting only the hard rules')
          ? 'rules'
          : 'summary';
      const out = behaviour(kind, args.userPrompt);
      if (out === 'invalid') throw new StructuredOutputError('summarizer', 2, '', null);
      return { data: out, resolvedModel: 'm', usedFallbackModel: false };
    }) as never);
  }

  afterEach(async () => {
    const { callStructured } = await gateway();
    if (defaultImpl) vi.mocked(callStructured).mockImplementation(defaultImpl as never);
  });

  const happy: Behaviour = (kind) =>
    kind === 'combined' ? { summary: 'S', rules: ['R1'] }
      : kind === 'rules' ? { rules: ['R1'] }
        : { summary: 'S' };

  async function calls() {
    const { callStructured } = await gateway();
    return vi.mocked(callStructured).mock.calls as unknown as [unknown, CallArgs][];
  }

  it('separate mode (explicit or default) makes two calls per supplied bible', async () => {
    await setBehaviour(happy);
    const { createUniverse } = await import('@/lib/engine/universes');
    await createUniverse(OWNER, { ...base, canonBible: publicBible, privateCanonBible: privateBible }, testUsage, undefined, { passes: { canon: 'separate' } });
    expect(await calls()).toHaveLength(4);
    vi.mocked((await gateway()).callStructured).mockClear();
    await createUniverse(OWNER, { ...base, canonBible: publicBible, privateCanonBible: privateBible }, testUsage);
    expect(await calls()).toHaveLength(4);
    expect((await calls()).every(([, a]) => !a.systemPrompt.includes('Produce two things'))).toBe(true);
  });

  it('combined mode makes one call per bible: public plus private goes from four calls to two', async () => {
    await setBehaviour(happy);
    const { createUniverse } = await import('@/lib/engine/universes');
    await createUniverse(OWNER, { ...base, canonBible: publicBible, privateCanonBible: privateBible }, testUsage, undefined, combinedConfig);
    const made = await calls();
    expect(made).toHaveLength(2);
    for (const [, args] of made) expect(args.role).toBe('summarizer');
  });

  it('combined mode makes one call for a public bible alone', async () => {
    await setBehaviour(happy);
    const { createUniverse } = await import('@/lib/engine/universes');
    await createUniverse(OWNER, { ...base, canonBible: publicBible }, testUsage, undefined, combinedConfig);
    expect(await calls()).toHaveLength(1);
  });

  it('no bible means zero calls in both modes with both variants null', async () => {
    await setBehaviour(happy);
    const { createUniverse } = await import('@/lib/engine/universes');
    for (const config of [null, combinedConfig]) {
      const version = await createUniverse(OWNER, base, testUsage, undefined, config);
      expect(version.canonBibleSummary).toBeNull();
      expect(version.canonBibleRulesOnly).toBeNull();
    }
    expect(await calls()).toHaveLength(0);
  });

  it('stores identical shapes in both modes', async () => {
    await setBehaviour(happy);
    const { createUniverse } = await import('@/lib/engine/universes');
    const input = { ...base, canonBible: publicBible, privateCanonBible: privateBible };
    const separate = await createUniverse(OWNER, input, testUsage);
    const combined = await createUniverse(OWNER, input, testUsage, undefined, combinedConfig);
    expect(combined.canonBibleSummary).toEqual(separate.canonBibleSummary);
    expect(combined.canonBibleRulesOnly).toEqual(separate.canonBibleRulesOnly);
    expect(combined.canonBibleSummary).toEqual({ summary: 'S' });
    expect(combined.canonBibleRulesOnly).toEqual({ rules: ['R1'] });
    const privSeparate = state.privateVersions.get(`${separate.universeId}-v1`)!;
    const privCombined = state.privateVersions.get(`${combined.universeId}-v1`)!;
    expect(privCombined.canon_bible_summary).toEqual({ summary: 'S' });
    expect(privCombined.canon_bible_summary).toEqual(privSeparate.canon_bible_summary);
    expect(privCombined.canon_bible_rules_only).toEqual(privSeparate.canon_bible_rules_only);
  });

  it('never mixes audiences in either mode', async () => {
    await setBehaviour((kind, prompt) => {
      const sentinel = prompt.includes(PUBLIC_SENTINEL) ? PUBLIC_SENTINEL : PRIVATE_SENTINEL;
      return kind === 'combined' ? { summary: sentinel, rules: [sentinel] }
        : kind === 'rules' ? { rules: [sentinel] } : { summary: sentinel };
    });
    const { createUniverse } = await import('@/lib/engine/universes');
    for (const config of [null, combinedConfig]) {
      vi.mocked((await gateway()).callStructured).mockClear();
      const version = await createUniverse(OWNER, { ...base, canonBible: publicBible, privateCanonBible: privateBible }, testUsage, undefined, config);
      expect(version.canonBibleSummary).toEqual({ summary: PUBLIC_SENTINEL });
      expect(version.canonBibleRulesOnly).toEqual({ rules: [PUBLIC_SENTINEL] });
      expect(state.privateVersions.get(`${version.universeId}-v1`)).toMatchObject({ canon_bible_summary: { summary: PRIVATE_SENTINEL }, canon_bible_rules_only: { rules: [PRIVATE_SENTINEL] } });
      const made = await calls();
      const withPublic = made.filter(([, a]) => a.userPrompt.includes(PUBLIC_SENTINEL));
      const withPrivate = made.filter(([, a]) => a.userPrompt.includes(PRIVATE_SENTINEL));
      expect(withPublic.length).toBeGreaterThan(0);
      expect(withPrivate.length).toBeGreaterThan(0);
      for (const [, a] of withPublic) expect(a.userPrompt).not.toContain(PRIVATE_SENTINEL);
      for (const [, a] of withPrivate) expect(a.userPrompt).not.toContain(PUBLIC_SENTINEL);
    }
  });

  it('combined invalid twice invokes two separate fallback helpers', async () => {
    await setBehaviour((kind, prompt) => (kind === 'combined' ? 'invalid' : happy(kind, prompt)));
    const { createUniverse } = await import('@/lib/engine/universes');
    const version = await createUniverse(OWNER, { ...base, canonBible: publicBible }, testUsage, undefined, combinedConfig);
    expect(await calls()).toHaveLength(3);
    expect(version.canonBibleSummary).toEqual({ summary: 'S' });
    expect(version.canonBibleRulesOnly).toEqual({ rules: ['R1'] });
  });

  it('in the fallback one parse failure leaves the other variant stored', async () => {
    await setBehaviour((kind, prompt) => (kind === 'combined' || kind === 'rules' ? 'invalid' : happy(kind, prompt)));
    const { createUniverse } = await import('@/lib/engine/universes');
    const version = await createUniverse(OWNER, { ...base, canonBible: publicBible }, testUsage, undefined, combinedConfig);
    expect(version.canonBibleSummary).toEqual({ summary: 'S' });
    expect(version.canonBibleRulesOnly).toBeNull();
  });

  it('a transport error propagates with no fallback call', async () => {
    await setBehaviour((kind, prompt) => {
      if (kind === 'combined') throw new Error('network down');
      return happy(kind, prompt);
    });
    const { createUniverse } = await import('@/lib/engine/universes');
    await expect(
      createUniverse(OWNER, { ...base, canonBible: publicBible }, testUsage, undefined, combinedConfig),
    ).rejects.toThrow('network down');
    expect(await calls()).toHaveLength(1);
    expect(state.versions.size).toBe(0);
  });

  it('publishUniverseVersion keeps separate mode when no config is supplied', async () => {
    const { createUniverse, publishUniverseVersion } = await import('@/lib/engine/universes');
    const v1 = await createUniverse(OWNER, base, testUsage);
    await setBehaviour(happy);
    await publishUniverseVersion(v1.universeId, OWNER, { ...base, canonBible: publicBible, privateCanonBible: privateBible }, testUsage);
    expect(await calls()).toHaveLength(4);
  });
});

describe('base character fields in stored universes (profile-character-library 1.3)', () => {
  const BASE_KEYS = ['description', 'appearance', 'personality', 'attitudes', 'ambitions', 'backstory', 'notes'];
  const keysOf = (schema: { entity_types: Record<string, { fields: { key: string }[] }> }, type: string) =>
    schema.entity_types[type]?.fields.map((field) => field.key) ?? [];

  it('createUniverse sends the merged schema to the database', async () => {
    const { createUniverse } = await import('@/lib/engine/universes');
    await createUniverse(OWNER, { name: 'Ashfall', entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', progressionConfig: {} }, testUsage);
    const call = state.calls.find((c) => c.name === 'create_universe_with_version');
    const sent = call?.args.p_entity_schema as { entity_types: Record<string, { fields: { key: string }[] }> };
    expect(keysOf(sent, 'character')).toEqual(['abilities', ...BASE_KEYS]);
  });

  it('publishUniverseVersion sends the merged schema to the database', async () => {
    const { createUniverse, publishUniverseVersion } = await import('@/lib/engine/universes');
    const v1 = await createUniverse(OWNER, { name: 'Ashfall', entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', progressionConfig: {} }, testUsage);
    state.calls = [];
    await publishUniverseVersion(v1.universeId, OWNER, { name: 'Ashfall', entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', progressionConfig: {} }, testUsage);
    const call = state.calls.find((c) => c.name === 'publish_universe_version');
    const sent = call?.args.p_entity_schema as { entity_types: Record<string, { fields: { key: string }[] }> };
    expect(keysOf(sent, 'character')).toEqual(['abilities', ...BASE_KEYS]);
  });

  it('an old stored version without base fields reads back with them (read-time merge)', async () => {
    state.universes.set('u-old', { id: 'u-old', owner_id: OWNER, name: 'Old', created_at: 'x' });
    state.versions.set('u-old-v1', {
      id: 'u-old-v1', universe_id: 'u-old', version: 1, entity_schema: POWER_SCHEMA,
      progression_model: 'none', progression_config: {}, context_policy: null,
      canon_bible_summary: null, canon_bible_rules_only: null, validation_rules: [],
      published_at: '2026-01-01T00:00:00Z',
    });
    const { getUniverseVersion } = await import('@/lib/engine/universes');
    const version = await getUniverseVersion('u-old', 1);
    expect(keysOf(version.entitySchema, 'character')).toEqual(['abilities', ...BASE_KEYS]);
  });

  it('loadMergedUniverseVersion merges, returns null for a missing version and wraps read errors', async () => {
    state.universes.set('u-old', { id: 'u-old', owner_id: OWNER, name: 'Old', created_at: 'x' });
    state.versions.set('u-old-v1', {
      id: 'u-old-v1', universe_id: 'u-old', version: 1, entity_schema: POWER_SCHEMA,
      progression_model: 'none', progression_config: {}, context_policy: null,
      canon_bible_summary: null, canon_bible_rules_only: null, validation_rules: [],
      published_at: '2026-01-01T00:00:00Z',
    });
    const { loadMergedUniverseVersion, UniverseVersionReadError } = await import('@/lib/engine/universes');
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const client = createServiceRoleClient();
    const loaded = await loadMergedUniverseVersion(client, 'u-old', 1);
    expect(keysOf(loaded!.entitySchema, 'character')).toEqual(['abilities', ...BASE_KEYS]);
    expect(await loadMergedUniverseVersion(client, 'u-old', 9)).toBeNull();

    const failing = {
      from: () => {
        const b: Record<string, unknown> = {};
        b.select = () => b;
        b.eq = () => b;
        b.maybeSingle = async () => ({ data: null, error: { message: 'boom', code: '42P01' } });
        return b;
      },
    } as unknown as ReturnType<typeof createServiceRoleClient>;
    await expect(loadMergedUniverseVersion(failing, 'u', 1)).rejects.toBeInstanceOf(UniverseVersionReadError);
    await expect(loadMergedUniverseVersion(failing, 'u', 1)).rejects.toMatchObject({ code: '42P01' });
  });
  it('a story pinned to v1 gets v1 merged while v2 exists (task 1.3 old-version test)', async () => {
    state.universes.set('u-two', { id: 'u-two', owner_id: OWNER, name: 'Two', created_at: 'x' });
    const row = (version: number, schema: unknown) => ({
      id: `u-two-v${version}`, universe_id: 'u-two', version, entity_schema: schema,
      progression_model: 'none', progression_config: {}, context_policy: null,
      canon_bible_summary: null, canon_bible_rules_only: null, validation_rules: [],
      published_at: '2026-01-01T00:00:00Z',
    });
    const v2Schema = { entity_types: { character: { label: 'Character', fields: [{ key: 'newer', type: 'string' }] } } };
    // Newer row first: a loader that drops the version filter would return v2 and fail.
    state.versions.set('u-two-v2', row(2, v2Schema));
    state.versions.set('u-two-v1', row(1, POWER_SCHEMA));
    const { loadMergedUniverseVersion } = await import('@/lib/engine/universes');
    const { createServiceRoleClient } = await import('@/lib/supabase/server');
    const loaded = await loadMergedUniverseVersion(createServiceRoleClient(), 'u-two', 1);
    expect(loaded!.version).toBe(1);
    expect(keysOf(loaded!.entitySchema, 'character')).toEqual(['abilities', ...BASE_KEYS]);
    expect(keysOf(loaded!.entitySchema, 'character')).not.toContain('newer');
  });

  describe('a schema that defines a base key keeps its own label and required flag', () => {
    const CURATED: EntitySchema = {
      entity_types: {
        character: {
          label: 'Character',
          fields: [
            { key: 'backstory', label: 'Origin', required: true, type: 'text' },
            { key: 'notes', label: 'Clashing', type: 'number' },
          ],
        },
      },
    };
    type Sent = { entity_types: Record<string, { fields: { key: string; label?: string; description?: string; required?: boolean; type: string }[] }> };
    const check = (sent: Sent) => {
      const fields = sent.entity_types.character!.fields;
      expect(fields.filter((field) => field.key === 'backstory')).toHaveLength(1);
      expect(fields.find((field) => field.key === 'backstory')).toMatchObject({ label: 'Origin', required: true, type: 'text' });
      expect(fields.find((field) => field.key === 'notes')).toMatchObject({ type: 'text' });
      expect(fields.find((field) => field.key === 'notes')?.label).not.toBe('Clashing');
      expect(fields.find((field) => field.key === 'description')).toBeDefined();
    };

    it('createUniverse', async () => {
      const { createUniverse } = await import('@/lib/engine/universes');
      await createUniverse(OWNER, { name: 'Curated', entitySchema: CURATED, progressionModel: 'ability_unlock', progressionConfig: {} }, testUsage);
      check(state.calls.find((c) => c.name === 'create_universe_with_version')!.args.p_entity_schema as Sent);
    });

    it('publishUniverseVersion', async () => {
      const { createUniverse, publishUniverseVersion } = await import('@/lib/engine/universes');
      const v1 = await createUniverse(OWNER, { name: 'Curated', entitySchema: POWER_SCHEMA, progressionModel: 'ability_unlock', progressionConfig: {} }, testUsage);
      state.calls = [];
      await publishUniverseVersion(v1.universeId, OWNER, { name: 'Curated', entitySchema: CURATED, progressionModel: 'ability_unlock', progressionConfig: {} }, testUsage);
      check(state.calls.find((c) => c.name === 'publish_universe_version')!.args.p_entity_schema as Sent);
    });
  });
});
