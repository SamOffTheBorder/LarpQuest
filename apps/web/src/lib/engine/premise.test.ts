import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Premise generation, regeneration, and approval against a fake database.
 *
 * The invariant this file exists for: a section the owner accepted or edited
 * survives regeneration byte-identical, *even when the model returns
 * something different for it*. That is the whole point of the like/dislike
 * loop — a re-roll must only ever change what the owner rejected.
 *
 * The second invariant is that approval seeds real state: kept cast members
 * become entities through `createEntity` (so history rows and pinned-schema
 * validation both run), cut members seed nothing, and a cast member that
 * fails to create does not take the story down with it.
 */

const state = vi.hoisted(() => ({
  drafts: new Map<string, Record<string, unknown>>(),
  stories: new Map<string, Record<string, unknown>>(),
  entities: [] as { storyId: string; type: string; name: string; data: unknown }[],
  modelResponses: [] as unknown[],
  modelPrompts: [] as string[],
  modelConfigs: [] as unknown[],
  entityFailures: new Set<string>(),
  usageRows: [] as { role: string; storyId: string | null; userId: string | null }[],
  createStoryInputs: [] as Record<string, unknown>[],
  arcDraftBehavior: 'ok' as 'ok' | 'throw',
  arcDraftSeeds: [] as string[],
  stashedArcPlans: [] as unknown[],
  privateBeatBehavior: 'ok' as 'ok' | 'throw',
  privateBeatCalls: [] as { storyId: string; userId: string; arcName: string; beat: unknown }[],
  universeVersionBehavior: 'ok' as 'ok' | 'throw',
  entitySchema: { entity_types: {} } as { entity_types: Record<string, { label: string; fields: unknown[] }> },
}));

// gateway.ts (imported below via vi.importActual, since only callStructured
// is stubbed) reads env.ts at module load, which parses process.env eagerly.
// vi.hoisted runs before any vi.mock factory, so this must set the required
// vars here rather than as a plain top-level statement.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
  process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
  process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
  process.env.WORKER_SECRET ??= 'test-worker-secret-value';
});

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/json', () => ({ toJson: (v: unknown) => v }));

vi.mock('@/lib/ai/api-key', () => ({
  resolveUserApiKey: async () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: (storyId: string | null, userId: string | null) => ({
    async record(entry: { role: string }) {
      state.usageRows.push({ role: entry.role, storyId, userId });
    },
  }),
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: () => ({ async assertWithinBudget() {} }),
}));

vi.mock('@/lib/ai/gateway', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/gateway')>('@/lib/ai/gateway');

  return {
    ...actual,
    async callStructured(
      deps: { usage: { record: (e: unknown) => Promise<void> } },
      args: { role: string; userPrompt: string; modelConfig: unknown; schema: { parse: (v: unknown) => unknown } },
    ) {
      state.modelPrompts.push(args.userPrompt);
      state.modelConfigs.push(args.modelConfig);
      await deps.usage.record({ role: args.role });

      const next = state.modelResponses.shift();
      if (next === undefined) {
        throw new Error('no queued model response');
      }
      if (next instanceof Error) {
        throw next;
      }

      return { data: args.schema.parse(next), resolvedModel: 'test-model', usedFallbackModel: true };
    },
  };
});

vi.mock('@/lib/engine/stories', () => ({
  createStory: async (userId: string, input: Record<string, unknown>) => {
    state.createStoryInputs.push(input);
    const id = `story-${state.stories.size + 1}`;
    state.stories.set(id, { id, ownerId: userId, title: input.title as string, worldLedger: {} });
    return { id, title: input.title as string, universeId: input.universeId as string | null };
  },
}));

vi.mock('@/lib/engine/entities', () => ({
  createEntity: async (
    storyId: string,
    _userId: string,
    input: { type: string; name: string; data: unknown },
  ) => {
    if (state.entityFailures.has(input.name)) {
      throw new Error(`schema rejected ${input.name}`);
    }
    state.entities.push({ storyId, type: input.type, name: input.name, data: input.data });
    return { id: `entity-${state.entities.length}` };
  },
}));

vi.mock('@/lib/engine/universes', () => ({
  getLatestUniverseVersion: async () => {
    if (state.universeVersionBehavior === 'throw') {
      throw new Error('universe lookup down');
    }
    return {
      canonBibleRulesOnly: { rules: ['no resurrection'] },
      canonBibleSummary: null,
      entitySchema: state.entitySchema,
    };
  },
}));

vi.mock('@/lib/engine/world-authoring', () => ({
  draftArcPlan: async (_storyId: string, _userId: string, seed?: string) => {
    if (state.arcDraftBehavior === 'throw') {
      throw new Error('arc planner down');
    }
    state.arcDraftSeeds.push(seed ?? '');
    return [
      { name: 'Opening Arc', summary: 'From the hooks.', characters: [], kind: 'plot', chaptersAway: 0 },
    ];
  },
  stashArcPlanDraft: async (_storyId: string, plan: unknown) => {
    state.stashedArcPlans.push(plan);
  },
  addPrivateArmedBeat: async (storyId: string, userId: string, arcName: string, beat: unknown) => {
    state.privateBeatCalls.push({ storyId, userId, arcName, beat });
    if (state.privateBeatBehavior === 'throw') {
      throw new Error('beat scheduling down');
    }
    return [];
  },
}));

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    if (table === 'story_premise_drafts') {
      const filters: Record<string, unknown> = {};
      const chain = {
        select: () => chain,
        eq(column: string, value: unknown) {
          filters[column] = value;
          return chain;
        },
        order: () => chain,
        async maybeSingle() {
          return { data: state.drafts.get(filters.id as string) ?? null, error: null };
        },
        update(patch: Record<string, unknown>) {
          return {
            eq(_column: string, value: unknown) {
              const existing = state.drafts.get(value as string);
              if (existing !== undefined) {
                state.drafts.set(value as string, { ...existing, ...patch });
              }
              const updated = {
                select: () => ({
                  async maybeSingle() {
                    return { data: state.drafts.get(value as string) ?? null, error: null };
                  },
                }),
                then: (resolve: (v: { error: null }) => void) => resolve({ error: null }),
              };
              return updated;
            },
          };
        },
      };
      return chain;
    }

    if (table === 'stories') {
      return {
        update(patch: Record<string, unknown>) {
          return {
            async eq(_column: string, value: unknown) {
              const existing = state.stories.get(value as string);
              if (existing !== undefined) {
                state.stories.set(value as string, { ...existing, ...patch });
              }
              return { error: null };
            },
          };
        },
      };
    }

    throw new Error(`unexpected table ${table}`);
  }

  return { createServiceRoleClient: () => ({ from }) };
});

const {
  approvePremise,
  editSection,
  acceptSection,
  rejectSection,
  generatePremise,
  NothingToRegenerateError,
  regeneratePremise,
  setCastMemberKept,
  updateHook,
  checkCastAgainstSchema,
} = await import('@/lib/engine/premise');
const { PremiseDraftNotFoundError } = await import('@/lib/engine/premise-drafts');
const { effectiveContent, fromGenerated } = await import('@/lib/engine/premise-schema');

describe('premise model configuration', () => {
  it.each([false, true])('preserves each legacy preset model (local=%s)', async (useLocalModelPreset) => {
    const { premiseModelConfig } = await import('@/lib/engine/premise');
    const { premiseInputSchema } = await import('@/lib/engine/premise-schema');
    const { MODEL_ROLES, resolveModel } = await import('@/lib/ai/roles');
    const strict = 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M';
    const text = 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M';
    const fast = [strict, 'anthropic/claude-haiku-4.5', 'anthropic/claude-haiku-4.5', 'openrouter/free', 'openrouter/free', 'openrouter/free', 'openrouter/free', strict, text, text, strict, 'openai/text-embedding-3-small', strict, 'google/gemini-2.5-flash-image', 'kling-v2.1', text];
    const local = [strict, strict, strict, strict, strict, strict, text, strict, text, text, strict, 'openai/text-embedding-3-small', text, 'google/gemini-2.5-flash-image', 'kling-v2.1', text];
    const input = premiseInputSchema.parse({ pitch: 'A story', contentRating: 'teen', useLocalModelPreset });
    const resolved = MODEL_ROLES.map((role) => resolveModel(role, premiseModelConfig(input)));
    expect(resolved.map((item) => item.model)).toEqual(useLocalModelPreset ? local : fast);
    expect(resolved.map((item) => item.usedFallback)).toEqual([false, false, false, false, false, false, false, false, false, false, false, true, false, true, true, false]);
  });
});

const OWNER = 'user-1';

/** Let a fire-and-forget `void promise.catch(...)` settle before asserting. */
const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

const generated = {
  title: 'The Long Fall',
  tldr: 'A crew takes one last job.',
  setting: 'A city built vertically, in perpetual rain.',
  openingSituation: 'The vault door closes early.',
  cast: [
    {
      name: 'Vesper',
      type: 'character',
      role: 'fixer',
      description: 'Runs the crew.',
      capabilities: [],
      privateTrigger: {
        summary: 'Vesper learns who tipped off the arcology.',
        trigger: 'The informant is unmasked on-page.',
      },
    },
    { name: 'Tan', type: 'character', role: 'infiltrator', description: 'Gets inside.', capabilities: [] },
  ],
  hooks: [{ description: 'Someone tipped off the arcology.', gate: 'The informant is named on-page.' }],
  toneGuidance: 'Wry and tense.',
};

const rewritten = {
  ...generated,
  title: 'Something Else',
  tldr: 'A totally different pitch.',
  setting: 'A rewritten setting the owner never asked for.',
  openingSituation: 'A different opening.',
  cast: [{ name: 'Nobody', type: 'character', role: 'stranger', description: 'New.', capabilities: [] }],
  hooks: [{ description: 'A different hook.', gate: '' }],
  toneGuidance: 'Different tone.',
};

function seedDraft(overrides: Record<string, unknown> = {}): string {
  const id = 'draft-1';
  state.drafts.set(id, {
    id,
    owner_id: OWNER,
    status: 'draft',
    input: {
      pitch: 'A heist that goes wrong immediately.',
      settingSketch: '',
      toneNotes: '',
      mustInclude: '',
      mustAvoid: '',
      castSize: 2,
      contentRating: 'teen',
      universeId: null,
    },
    premise: {},
    notes: '',
    story_id: null,
    created_at: '2026-08-27T00:00:00Z',
    updated_at: '2026-08-27T00:00:00Z',
    ...overrides,
  });
  return id;
}

beforeEach(() => {
  state.drafts.clear();
  state.stories.clear();
  state.entities.length = 0;
  state.modelResponses.length = 0;
  state.modelPrompts.length = 0;
  state.modelConfigs.length = 0;
  state.entityFailures.clear();
  state.usageRows.length = 0;
  state.createStoryInputs.length = 0;
  state.arcDraftBehavior = 'ok';
  state.arcDraftSeeds.length = 0;
  state.stashedArcPlans.length = 0;
  state.privateBeatBehavior = 'ok';
  state.privateBeatCalls.length = 0;
  state.universeVersionBehavior = 'ok';
  state.entitySchema = { entity_types: {} };
});

describe('generatePremise', () => {
  it('stores every section as pending and records usage against the user', async () => {
    const id = seedDraft();
    state.modelResponses.push(generated);

    const draft = await generatePremise(id, OWNER);

    expect(draft.premise?.tldr.status).toBe('pending');
    expect(draft.premise?.cast.content).toHaveLength(2);
    expect(state.usageRows).toEqual([{ role: 'premise', storyId: null, userId: OWNER }]);
  });

  it('leaves the draft untouched when the model call fails', async () => {
    const id = seedDraft();
    state.modelResponses.push(new Error('transport exploded'));

    await expect(generatePremise(id, OWNER)).rejects.toThrow('transport exploded');
    expect(state.drafts.get(id)?.premise).toEqual({});
  });

  it('resolves the premise model from the fast hybrid preset by default', async () => {
    const id = seedDraft();
    state.modelResponses.push(generated);

    await generatePremise(id, OWNER);

    // fastDefaultModelConfig(): hosted narrator/premise, local strict roles.
    const config = state.modelConfigs[0] as Record<string, string>;
    expect(config.premise).toBe('openrouter/free');
    expect(config.validator).toContain('ollama/');
  });

  it.each([{}, { model: 'opus' as const, effort: 'high' as const }])('uses subscription for premise generation: %o', async (subscriptionChoice) => {
    const id = seedDraft({ input: { pitch: 'A heist', settingSketch: '', toneNotes: '', mustInclude: '', mustAvoid: '', castSize: 2, contentRating: 'teen', universeId: null, useLocalModelPreset: false, subscriptionChoice } });
    state.modelResponses.push(generated);
    await generatePremise(id, OWNER);
    const { claudeSubscriptionModelConfig } = await import('@/lib/ai/roles');
    expect(state.modelConfigs[0]).toEqual(claudeSubscriptionModelConfig(subscriptionChoice.model ? { model: subscriptionChoice.model, effort: subscriptionChoice.effort } : undefined));
  });

  it('resolves the premise model from the local preset when the GM chose it', async () => {
    const id = seedDraft({
      input: {
        pitch: 'A heist that goes wrong immediately.',
        settingSketch: '',
        toneNotes: '',
        mustInclude: '',
        mustAvoid: '',
        castSize: 2,
        contentRating: 'teen',
        universeId: null,
        useLocalModelPreset: true,
      },
    });
    state.modelResponses.push(generated);

    await generatePremise(id, OWNER);

    const config = state.modelConfigs[0] as Record<string, string>;
    expect(config.premise).toContain('ollama/');
    expect(config.narrator).toContain('ollama/');
    expect(config.validator).toContain('ollama/');
  });

  it('merges the GM per-role overrides over the base preset for premise generation', async () => {
    const id = seedDraft({
      input: {
        pitch: 'A heist that goes wrong immediately.',
        settingSketch: '',
        toneNotes: '',
        mustInclude: '',
        mustAvoid: '',
        castSize: 2,
        contentRating: 'teen',
        universeId: null,
        useLocalModelPreset: false,
        modelConfig: { premise: 'anthropic/claude-sonnet-4.5', narrator: 'x-ai/grok-4' },
      },
    });
    state.modelResponses.push(generated);

    await generatePremise(id, OWNER);

    const config = state.modelConfigs[0] as Record<string, string>;
    // Overrides win…
    expect(config.premise).toBe('anthropic/claude-sonnet-4.5');
    expect(config.narrator).toBe('x-ai/grok-4');
    // …and unset roles keep the fast-hybrid base.
    expect(config.validator).toContain('ollama/');
  });

  it('refuses a draft the user does not own', async () => {
    const id = seedDraft();

    await expect(generatePremise(id, 'someone-else')).rejects.toBeInstanceOf(
      PremiseDraftNotFoundError,
    );
  });
});

describe('regeneratePremise', () => {
  it('keeps accepted content byte-identical even when the model rewrites it', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await acceptSection(id, OWNER, 'setting');
    await rejectSection(id, OWNER, 'tldr');
    state.modelResponses.push(rewritten);

    const draft = await regeneratePremise(id, OWNER);

    // Pinned: survives the model's attempt to rewrite it.
    expect(draft.premise?.setting.content).toBe(generated.setting);
    expect(draft.premise?.setting.status).toBe('accepted');
    // Rejected: replaced.
    expect(draft.premise?.tldr.content).toBe(rewritten.tldr);
  });

  it('preserves an owner edit and its attribution', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await editSection(id, OWNER, 'tldr', 'My own TLDR.');
    state.modelResponses.push(rewritten);

    const draft = await regeneratePremise(id, OWNER);

    expect(draft.premise?.tldr.status).toBe('edited');
    expect(effectiveContent(draft.premise!, 'tldr')).toBe('My own TLDR.');
  });

  it('holds the title steady unless everything is being regenerated', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await acceptSection(id, OWNER, 'setting');
    state.modelResponses.push(rewritten);

    expect((await regeneratePremise(id, OWNER)).premise?.title).toBe('The Long Fall');
  });

  it('takes a new title when no section was settled', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    state.modelResponses.push(rewritten);

    expect((await regeneratePremise(id, OWNER)).premise?.title).toBe('Something Else');
  });

  it('makes no model call when every section is settled', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    for (const key of ['tldr', 'setting', 'openingSituation', 'cast', 'hooks', 'toneGuidance'] as const) {
      await acceptSection(id, OWNER, key);
    }

    await expect(regeneratePremise(id, OWNER)).rejects.toBeInstanceOf(NothingToRegenerateError);
    expect(state.modelPrompts).toHaveLength(0);
  });

  it('leaves the reviewed premise intact when regeneration fails', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await acceptSection(id, OWNER, 'setting');
    state.modelResponses.push(new Error('model down'));

    await expect(regeneratePremise(id, OWNER)).rejects.toThrow('model down');

    const stored = state.drafts.get(id)?.premise as { setting: { content: string } };
    expect(stored.setting.content).toBe(generated.setting);
  });

  it('generates from scratch when the draft has no premise yet', async () => {
    const id = seedDraft();
    state.modelResponses.push(generated);

    expect((await regeneratePremise(id, OWNER)).premise?.title).toBe('The Long Fall');
  });
});

describe('setCastMemberKept', () => {
  it('cuts one member while retaining it and leaving the others kept', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    const draft = await setCastMemberKept(id, OWNER, 1, false);
    const cast = effectiveContent(draft.premise!, 'cast');

    expect(cast.map((m) => m.kept)).toEqual([true, false]);
    // Retained, not deleted.
    expect(cast).toHaveLength(2);
  });

  it('restores a cut member with its content intact', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await setCastMemberKept(id, OWNER, 0, false);

    const draft = await setCastMemberKept(id, OWNER, 0, true);
    const cast = effectiveContent(draft.premise!, 'cast');

    expect(cast[0]).toMatchObject({ name: 'Vesper', kept: true, description: 'Runs the crew.' });
  });

  it('rejects an index outside the cast', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await expect(setCastMemberKept(id, OWNER, 5, false)).rejects.toThrow('No cast member at index 5');
  });
});

describe('updateHook', () => {
  it("edits one hook's description and gate, leaving others untouched", async () => {
    const twoHooks = {
      ...generated,
      hooks: [
        { description: 'First hook.', gate: 'First gate.' },
        { description: 'Second hook.', gate: 'Second gate.' },
      ],
    };
    const id = seedDraft({ premise: fromGenerated(twoHooks) });

    const draft = await updateHook(id, OWNER, 0, { description: 'Rewritten first hook.', gate: 'New gate.' });
    const hooks = effectiveContent(draft.premise!, 'hooks');

    expect(hooks[0]).toEqual({ description: 'Rewritten first hook.', gate: 'New gate.' });
    expect(hooks[1]).toEqual({ description: 'Second hook.', gate: 'Second gate.' });
  });

  it('marks the hooks section edited', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    const draft = await updateHook(id, OWNER, 0, { description: 'Edited.', gate: '' });

    expect(draft.premise!.hooks.status).toBe('edited');
  });

  it('rejects an index outside the hooks list', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await expect(updateHook(id, OWNER, 5, { description: 'x', gate: '' })).rejects.toThrow(
      'No hook at index 5',
    );
  });
});

describe('checkCastAgainstSchema', () => {
  it('returns no warnings when no universe is pinned', async () => {
    const cast = effectiveContent(fromGenerated(generated), 'cast');

    expect(await checkCastAgainstSchema(null, cast)).toEqual({});
  });

  it('flags a cast member whose type is not in the universe schema', async () => {
    state.entitySchema = { entity_types: { ninja: { label: 'Ninja', fields: [] } } };
    const cast = effectiveContent(fromGenerated(generated), 'cast'); // type: 'character'

    const warnings = await checkCastAgainstSchema('universe-1', cast);

    expect(warnings.Vesper).toBeDefined();
    expect(warnings.Vesper![0]).toContain('character');
  });

  it('returns no warning for a recognized type with no capabilities', async () => {
    state.entitySchema = { entity_types: { character: { label: 'Character', fields: [] } } };
    const cast = [
      { name: 'Tan', type: 'character', role: 'infiltrator', description: 'x', kept: true, capabilities: [] },
    ];

    expect(await checkCastAgainstSchema('universe-1', cast)).toEqual({});
  });

  it('flags capabilities with nowhere in the schema to live', async () => {
    state.entitySchema = { entity_types: { character: { label: 'Character', fields: [] } } };
    const cast = [
      {
        name: 'Vesper',
        type: 'character',
        role: 'fixer',
        description: 'x',
        kept: true,
        capabilities: [{ name: 'Reads a room', limit: 'Once per scene.' }],
      },
    ];

    const warnings = await checkCastAgainstSchema('universe-1', cast);

    expect(warnings.Vesper).toBeDefined();
    expect(warnings.Vesper![0]).toContain('capabilities');
  });

  it('returns no warning when the schema has a capability_list field for the type', async () => {
    state.entitySchema = {
      entity_types: {
        character: { label: 'Character', fields: [{ key: 'jutsu', type: 'capability_list' }] },
      },
    };
    const cast = [
      {
        name: 'Vesper',
        type: 'character',
        role: 'fixer',
        description: 'x',
        kept: true,
        capabilities: [{ name: 'Reads a room', limit: 'Once per scene.' }],
      },
    ];

    expect(await checkCastAgainstSchema('universe-1', cast)).toEqual({});
  });

  it('returns no warnings, rather than throwing, when the universe lookup fails', async () => {
    state.universeVersionBehavior = 'throw';
    const cast = effectiveContent(fromGenerated(generated), 'cast');

    expect(await checkCastAgainstSchema('universe-1', cast)).toEqual({});
  });
});

describe('approvePremise', () => {
  it('creates the story, seeds the ledger, and seeds the kept cast as entities', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    const { storyId, failedCast } = await approvePremise(id, OWNER);

    expect(failedCast).toEqual([]);
    expect(state.entities.map((e) => e.name)).toEqual(['Vesper', 'Tan']);
    expect(state.entities[0]).toMatchObject({
      storyId,
      type: 'character',
      data: { role: 'fixer', description: 'Runs the crew.' },
    });

    const ledger = (state.stories.get(storyId) as { world_ledger: { premise: Record<string, unknown> } })
      .world_ledger.premise;
    expect(ledger.title).toBe('The Long Fall');
    expect(ledger.setting).toBe(generated.setting);
  });

  it('seeds nothing for cut members', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await setCastMemberKept(id, OWNER, 1, false);

    await approvePremise(id, OWNER);

    expect(state.entities.map((e) => e.name)).toEqual(['Vesper']);
  });

  it("schedules a kept cast member's private trigger as a beat", async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    const { storyId } = await approvePremise(id, OWNER);

    expect(state.privateBeatCalls).toHaveLength(1);
    expect(state.privateBeatCalls[0]).toMatchObject({
      storyId,
      userId: OWNER,
      arcName: 'Vesper',
      beat: {
        summary: 'Vesper learns who tipped off the arcology.',
        trigger: 'The informant is unmasked on-page.',
      },
    });
  });

  it('never schedules a beat for a cast member with no private trigger', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await approvePremise(id, OWNER);

    // Only Vesper has a privateTrigger in the fixture; Tan must not appear.
    expect(state.privateBeatCalls.map((c) => c.arcName)).toEqual(['Vesper']);
  });

  it('never schedules a beat for a cast member that was cut', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await setCastMemberKept(id, OWNER, 0, false); // Cut Vesper, the one with a trigger.

    await approvePremise(id, OWNER);

    expect(state.privateBeatCalls).toEqual([]);
  });

  it('does not fail approval or affect failedCast when beat scheduling throws', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    state.privateBeatBehavior = 'throw';

    const { storyId, failedCast } = await approvePremise(id, OWNER);

    expect(storyId).toBeTruthy();
    expect(failedCast).toEqual([]);
    // The entity itself is still created even though scheduling its beat failed.
    expect(state.entities.map((e) => e.name)).toEqual(['Vesper', 'Tan']);
  });

  it('carries the GM-chosen model preset into createStory', async () => {
    const withPreset = seedDraft({
      premise: fromGenerated(generated),
      input: {
        pitch: 'A heist that goes wrong immediately.',
        settingSketch: '',
        toneNotes: '',
        mustInclude: '',
        mustAvoid: '',
        castSize: 2,
        contentRating: 'teen',
        universeId: null,
        useLocalModelPreset: true,
      },
    });

    await approvePremise(withPreset, OWNER);

    expect(state.createStoryInputs[0]).toMatchObject({ useLocalModelPreset: true });
  });

  it('carries the GM per-role overrides into createStory alongside the base preset', async () => {
    const withOverrides = seedDraft({
      premise: fromGenerated(generated),
      input: {
        pitch: 'A heist that goes wrong immediately.',
        settingSketch: '',
        toneNotes: '',
        mustInclude: '',
        mustAvoid: '',
        castSize: 2,
        contentRating: 'teen',
        universeId: null,
        useLocalModelPreset: false,
        modelConfig: { premise: 'anthropic/claude-sonnet-4.5', narrator: 'x-ai/grok-4' },
      },
    });

    await approvePremise(withOverrides, OWNER);

    expect(state.createStoryInputs[0]).toMatchObject({
      useLocalModelPreset: false,
      modelConfig: { premise: 'anthropic/claude-sonnet-4.5', narrator: 'x-ai/grok-4' },
    });
  });

  it('omits modelConfig from createStory when the GM set no per-role overrides', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await approvePremise(id, OWNER);

    expect(state.createStoryInputs[0]).not.toHaveProperty('modelConfig');
  });

  it('defaults createStory to the hosted preset when the GM did not choose local', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await approvePremise(id, OWNER);

    expect(state.createStoryInputs[0]).toMatchObject({ useLocalModelPreset: false });
  });

  it('drafts and stashes a starter arc plan from the premise hooks in the background', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await approvePremise(id, OWNER);
    await flushMicrotasks();

    expect(state.arcDraftSeeds).toHaveLength(1);
    expect(state.arcDraftSeeds[0]).toContain('Unresolved hooks');
    expect(state.stashedArcPlans).toHaveLength(1);
  });

  it("threads a hook's gate into the starter arc-plan seed", async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await approvePremise(id, OWNER);
    await flushMicrotasks();

    expect(state.arcDraftSeeds[0]).toContain(
      'Someone tipped off the arcology. (fires when: The informant is named on-page.)',
    );
  });

  it('degrades a gate-less hook to its description alone in the seed', async () => {
    const noGate = {
      ...generated,
      hooks: [{ description: 'A quiet thread with no known trigger.', gate: '' }],
    };
    const id = seedDraft({ premise: fromGenerated(noGate) });

    await approvePremise(id, OWNER);
    await flushMicrotasks();

    expect(state.arcDraftSeeds[0]).toContain('A quiet thread with no known trigger.');
    expect(state.arcDraftSeeds[0]).not.toContain('fires when:');
  });

  it('still returns from approval when the background arc-plan draft throws', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    state.arcDraftBehavior = 'throw';
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { storyId } = await approvePremise(id, OWNER);
    await flushMicrotasks();

    expect(state.stories.has(storyId)).toBe(true);
    expect(state.stashedArcPlans).toHaveLength(0);
    expect(errorSpy).toHaveBeenCalledWith('starter arc-plan draft failed', expect.any(Object));
    errorSpy.mockRestore();
  });

  it('succeeds with no entities when every member was cut', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await setCastMemberKept(id, OWNER, 0, false);
    await setCastMemberKept(id, OWNER, 1, false);

    const { storyId } = await approvePremise(id, OWNER);

    expect(state.entities).toEqual([]);
    expect(state.stories.has(storyId)).toBe(true);
  });

  it('omits a rejected section from the ledger and seeds no cast when the cast is rejected', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await rejectSection(id, OWNER, 'hooks');
    await rejectSection(id, OWNER, 'cast');

    const { storyId } = await approvePremise(id, OWNER);
    const ledger = (state.stories.get(storyId) as { world_ledger: { premise: Record<string, unknown> } })
      .world_ledger.premise;

    expect(ledger.hooks).toBeUndefined();
    expect(state.entities).toEqual([]);
  });

  it('writes the owner edit to the ledger rather than the generated text', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    await editSection(id, OWNER, 'toneGuidance', 'Play it warmer than it looks.');

    const { storyId } = await approvePremise(id, OWNER);
    const ledger = (state.stories.get(storyId) as { world_ledger: { premise: Record<string, unknown> } })
      .world_ledger.premise;

    expect(ledger.toneGuidance).toBe('Play it warmer than it looks.');
  });

  it('keeps the story and names the failures when a cast member cannot be created', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });
    state.entityFailures.add('Tan');

    const { storyId, failedCast } = await approvePremise(id, OWNER);

    expect(state.stories.has(storyId)).toBe(true);
    expect(state.entities.map((e) => e.name)).toEqual(['Vesper']);
    expect(failedCast).toEqual([{ name: 'Tan', reason: 'schema rejected Tan' }]);
  });

  it('marks the draft approved and records the story it produced', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    const { storyId } = await approvePremise(id, OWNER);

    expect(state.drafts.get(id)).toMatchObject({ status: 'approved', story_id: storyId });
  });

  it('creates no story for a non-owner', async () => {
    const id = seedDraft({ premise: fromGenerated(generated) });

    await expect(approvePremise(id, 'someone-else')).rejects.toBeInstanceOf(
      PremiseDraftNotFoundError,
    );
    expect(state.stories.size).toBe(0);
  });
});

describe('universe-pinned generation', () => {
  it('passes canon context into the prompt', async () => {
    const id = seedDraft({
      input: {
        pitch: 'A heist.',
        settingSketch: '',
        toneNotes: '',
        mustInclude: '',
        mustAvoid: '',
        castSize: 2,
        contentRating: 'teen',
        universeId: '00000000-0000-4000-8000-000000000001',
      },
    });
    state.modelResponses.push(generated);

    await generatePremise(id, OWNER);

    expect(state.modelPrompts[0]).toContain('no resurrection');
  });
});
