import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Story creation's universe pin (Phase 2), against a fake database.
 *
 * The invariant under test: pinning happens once, at creation, to whatever
 * is the latest published version at that moment — and never moves on its
 * own afterward, only through an explicit upgrade call.
 */

const state = vi.hoisted(() => ({
  stories: new Map<string, Record<string, unknown>>(),
  members: new Map<string, Record<string, unknown>>(),
  universeVersions: new Map<string, Record<string, unknown>>(),
  universeReadable: true,
  guidedInput: null as Record<string, unknown> | null,
  resolutionCalls: [] as Record<string, unknown>[],
  resolutionError: null as string | null,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`); } }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'owner-1' }) }));
vi.mock('@/lib/rate-limit', () => ({ assertWithinRateLimit: async () => {}, RateLimitExceededError: class extends Error {} }));
vi.mock('@/lib/ai/world-pitch-call', () => ({ readWorldPitch: async () => ({ pitch: { universeName: 'Guided world' } }) }));
vi.mock('@/lib/research/drafts', () => ({ createDraft: async (_owner: string, input: Record<string, unknown>) => { state.guidedInput = input; return { id: 'draft-1' }; } }));

// universes.ts (imported transitively for the pinned-universe cases below)
// now imports the AI gateway for canon-bible compression, which reads
// serverEnv() and clientEnv at module scope — story persistence makes no
// model call itself, so this only needs to satisfy the import.
vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key' }),
  clientEnv: {},
}));

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const builder = {
      _filters: {} as Record<string, unknown>,
      _order: null as { column: string; ascending: boolean } | null,
      _limit: null as number | null,
      select() {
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
      update(values: Record<string, unknown>) {
        return {
          async eq(_column: string, value: unknown) {
            if (table === 'stories') {
              const existing = state.stories.get(value as string);
              if (existing !== undefined) {
                state.stories.set(value as string, { ...existing, ...values });
              }
            }
            return { error: null };
          },
        };
      },
      async maybeSingle() {
        if (table === 'stories') {
          return { data: state.stories.get(builder._filters.id as string) ?? null, error: null };
        }

        if (table === 'story_members') {
          const key = `${builder._filters.story_id}:${builder._filters.user_id}`;
          return { data: state.members.get(key) ?? null, error: null };
        }

        if (table === 'universe_versions') {
          let rows = [...state.universeVersions.values()].filter(
            (row) => row.universe_id === builder._filters.universe_id,
          );

          if (builder._order?.column === 'version' && builder._order.ascending === false) {
            rows = [...rows].sort((a, b) => (b.version as number) - (a.version as number));
          }

          if (builder._limit !== null) {
            rows = rows.slice(0, builder._limit);
          }

          return { data: rows[0] ?? null, error: null };
        }

        return { data: null, error: null };
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      async rpc(name: string, args: Record<string, unknown>) {
        if (name === 'set_story_resolution') {
          state.resolutionCalls.push(args);
          const story = state.stories.get(args.p_story_id as string);
          const role = state.members.get(`${args.p_story_id}:${args.p_actor_id}`)?.role;
          const code = state.resolutionError ?? (!story ? 'DR404' : role !== 'owner' && role !== 'gm' ? 'DR403' : story.universe_id ? 'DR409' : null);
          if (code) return { data: null, error: { code, message: 'SECRET SQL DATABASE DETAILS' } };
          story!.resolution_model = args.p_model;
          story!.resolution_config = args.p_config;
          return { data: story, error: null };
        }
        if (name === 'create_story') {
          const id = `story-${state.stories.size + 1}`;
          const row = {
            id,
            title: args.p_title,
            status: 'active',
            current_turn: 0,
            updated_at: '2026-08-17T00:00:00Z',
            content_rating: args.p_content_rating,
            world_ledger: {},
            model_config: args.p_model_config,
            universe_id: args.p_universe_id ?? null,
            universe_version: args.p_universe_version ?? null,
            turn_config: {},
          };
          state.stories.set(id, row);
          state.members.set(`${id}:${args.p_owner_id}`, { role: 'owner' });
          return { data: row, error: null };
        }

        if (name === 'upgrade_story_universe_version') {
          const id = args.p_story_id as string;
          const existing = state.stories.get(id);

          if (existing === undefined || existing.universe_id === null) {
            return { data: null, error: { message: 'no universe to upgrade' } };
          }

          const updated = { ...existing, universe_version: args.p_universe_version };
          state.stories.set(id, updated);
          return { data: updated, error: null };
        }

        return { data: null, error: null };
      },
    }),
    createClient: async () => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.universeReadable ? { id: UNIVERSE } : null, error: null }) }) }) }) }),
  };
});

const OWNER = 'owner-1';
const UNIVERSE = '11111111-1111-4111-8111-111111111111';
// HEAD preset snapshots in MODEL_ROLES order, including fallback flags.
const headStrict = 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M';
const headText = 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M';
const headFastModels = [headStrict, 'anthropic/claude-haiku-4.5', 'anthropic/claude-haiku-4.5', 'openrouter/free', 'openrouter/free', 'openrouter/free', 'openrouter/free', headStrict, headText, headText, headStrict, 'openai/text-embedding-3-small', headStrict, 'google/gemini-2.5-flash-image', 'kling-v2.1', headText];
const headLocalModels = [headStrict, headStrict, headStrict, headStrict, headStrict, headStrict, headText, headStrict, headText, headText, headStrict, 'openai/text-embedding-3-small', headText, 'google/gemini-2.5-flash-image', 'kling-v2.1', headText];
const headFallbacks = [false, false, false, false, false, false, false, false, false, false, false, true, false, true, true, false];

beforeEach(() => {
  state.universeReadable = true;
  state.stories.clear();
  state.members.clear();
  state.universeVersions.clear();
  state.guidedInput = null;
  state.resolutionCalls = [];
  state.resolutionError = null;

  state.universeVersions.set(`${UNIVERSE}-v1`, {
    universe_id: UNIVERSE,
    version: 1,
    entity_schema: { entity_types: {} },
    progression_model: 'none',
    progression_config: {},
    published_at: '2026-08-17T00:00:00Z',
  });
});

describe('createStory without a universe', () => {
  it.each([{}, { model: 'opus' as const, effort: 'high' as const }])('saves the subscription preset with overrides: %o', async (subscriptionChoice) => {
    const { createStory } = await import('@/lib/engine/stories');
    const { claudeSubscriptionModelConfig } = await import('@/lib/ai/roles');
    const expected = claudeSubscriptionModelConfig(subscriptionChoice.model ? { model: subscriptionChoice.model, effort: subscriptionChoice.effort } : undefined);
    const story = await createStory(OWNER, { title: 'Subscription', contentRating: 'teen', subscriptionChoice, modelConfig: { narrator: 'custom/narrator' } });
    expect(story.modelConfig).toEqual({ ...expected, narrator: 'custom/narrator', passes: { gatekeeper: 'batch' } });
    expect(story.modelConfig.embedder).toBeUndefined();
    expect(story.modelConfig.illustrator).toBeUndefined();
    expect(story.modelConfig.videographer).toBeUndefined();
  });

  it.each([false, true])('keeps the legacy preset snapshot when creating a story (local=%s)', async (useLocalModelPreset) => {
    const { createStory } = await import('@/lib/engine/stories');
    const { MODEL_ROLES, resolveModel } = await import('@/lib/ai/roles');
    const story = await createStory(OWNER, { title: 'Snapshot', contentRating: 'teen', useLocalModelPreset });
    const resolved = MODEL_ROLES.map((role) => resolveModel(role, story.modelConfig));
    expect(resolved.map((item) => item.model)).toEqual(useLocalModelPreset ? headLocalModels : headFastModels);
    expect(resolved.map((item) => item.usedFallback)).toEqual(headFallbacks);
  });

  it('persists tiers above preset models and below explicit overrides', async () => {
    const { createStory } = await import('@/lib/engine/stories');
    const { resolveModel } = await import('@/lib/ai/roles');
    const story = await createStory(OWNER, { title: 'Tier', contentRating: 'teen', useLocalModelPreset: true,
      modelConfig: { tiers: { judge: 'custom/judge' }, validator: 'custom/validator' } });
    expect(resolveModel('moderator', story.modelConfig).model).toBe('custom/judge');
    expect(resolveModel('validator', story.modelConfig).model).toBe('custom/validator');
  });
  it('leaves universeId/universeVersion null', async () => {
    const { createStory } = await import('@/lib/engine/stories');

    const story = await createStory(OWNER, {
      title: 'A Freeform Story',
      contentRating: 'teen',
      universeId: null,
      useLocalModelPreset: false,
    });

    expect(story.universeId).toBeNull();
    expect(story.universeVersion).toBeNull();
    expect(story.chapterFormat).toBe('standard');
  });

  it('merges modelConfig overrides over the base preset', async () => {
    const { createStory } = await import('@/lib/engine/stories');

    const story = await createStory(OWNER, {
      title: 'A Story With Model Overrides',
      contentRating: 'teen',
      universeId: null,
      useLocalModelPreset: false,
      modelConfig: { premise: 'anthropic/claude-sonnet-4.5', narrator: 'x-ai/grok-4' },
    });

    const config = state.stories.get(story.id)?.model_config as Record<string, string>;
    // Overrides win…
    expect(config.premise).toBe('anthropic/claude-sonnet-4.5');
    expect(config.narrator).toBe('x-ai/grok-4');
    // …unset roles keep the fast-hybrid base.
    expect(config.validator).toContain('ollama/');
  });

  it('applies the local base preset under partial modelConfig overrides', async () => {
    const { createStory } = await import('@/lib/engine/stories');

    const story = await createStory(OWNER, {
      title: 'A Local Story With One Override',
      contentRating: 'teen',
      universeId: null,
      useLocalModelPreset: true,
      modelConfig: { narrator: 'anthropic/claude-sonnet-4.5' },
    });

    const config = state.stories.get(story.id)?.model_config as Record<string, string>;
    expect(config.narrator).toBe('anthropic/claude-sonnet-4.5');
    expect(config.validator).toContain('ollama/');
  });

  it('stores an explicitly selected campaign format in turn_config', async () => {
    const { createStory } = await import('@/lib/engine/stories');
    const story = await createStory(OWNER, {
      title: 'A Campaign Story',
      contentRating: 'teen',
      universeId: null,
      chapterFormat: 'campaign',
      useLocalModelPreset: false,
    });

    expect(story.chapterFormat).toBe('campaign');
    expect(state.stories.get(story.id)?.turn_config).toEqual({ chapter_format: 'campaign' });
  });
});

describe('createStory with a universe', () => {
  it.each(['local', 'hosted'] as const)('preserves the guided %s preset and the later story defaults', async (preset) => {
    const { startGuidedWorldAction } = await import('@/app/stories/new/guided-actions');
    const { createStory } = await import('@/lib/engine/stories');
    const { MODEL_ROLES, resolveModel } = await import('@/lib/ai/roles');
    const form = new FormData();
    form.set('pitch', 'A guided world');
    form.set('modelPreset', preset);
    form.set('tier.writer', 'ignored/tier');
    await expect(startGuidedWorldAction({ status: 'idle' }, form)).rejects.toThrow('redirect:/universes/draft-1/review');
    expect(state.guidedInput).toEqual({ name: 'Guided world', modelPreset: preset });
    // Publishing the draft creates this pinned universe; the separate story form uses its normal preset.
    const story = await createStory(OWNER, { title: 'Guided story', contentRating: 'teen', universeId: UNIVERSE, useLocalModelPreset: false });
    const resolved = MODEL_ROLES.map((role) => resolveModel(role, story.modelConfig));
    expect(resolved.map((item) => item.model)).toEqual(headFastModels);
    expect(resolved.map((item) => item.usedFallback)).toEqual(headFallbacks);
  });
  it('pins the latest published version at creation time', async () => {
    const { createStory } = await import('@/lib/engine/stories');

    const story = await createStory(OWNER, {
      title: 'A Pinned Story',
      contentRating: 'teen',
      universeId: UNIVERSE,
      useLocalModelPreset: false,
    });

    expect(story.universeId).toBe(UNIVERSE);
    expect(story.universeVersion).toBe(1);
  });

  it('does not move when the universe publishes a newer version afterward', async () => {
    const { createStory } = await import('@/lib/engine/stories');

    const story = await createStory(OWNER, {
      title: 'A Pinned Story',
      contentRating: 'teen',
      universeId: UNIVERSE,
      useLocalModelPreset: false,
    });

    // Universe publishes v2 after the story was created.
    state.universeVersions.set(`${UNIVERSE}-v2`, {
      universe_id: UNIVERSE,
      version: 2,
      entity_schema: { entity_types: {} },
      progression_model: 'none',
      progression_config: {},
      published_at: '2026-08-17T01:00:00Z',
    });

    expect(state.stories.get(story.id)?.universe_version).toBe(1);
  });
});

describe('upgradeStoryUniverseVersion', () => {
  it('moves the pin only through an explicit call', async () => {
    const { createStory, upgradeStoryUniverseVersion } = await import('@/lib/engine/stories');

    const story = await createStory(OWNER, {
      title: 'A Pinned Story',
      contentRating: 'teen',
      universeId: UNIVERSE,
      useLocalModelPreset: false,
    });

    state.universeVersions.set(`${UNIVERSE}-v2`, {
      universe_id: UNIVERSE,
      version: 2,
      entity_schema: { entity_types: {} },
      progression_model: 'none',
      progression_config: {},
      published_at: '2026-08-17T01:00:00Z',
    });

    const upgraded = await upgradeStoryUniverseVersion(story.id, OWNER, 2);

    expect(upgraded.universeVersion).toBe(2);
  });
});

it('F1 refuses an unreadable source before creating a story or owner membership', async () => {
  const { createStory } = await import('./stories');
  state.universeReadable = false;
  await expect(createStory(OWNER, { title: 'Attack', contentRating: 'teen', universeId: UNIVERSE })).rejects.toMatchObject({ name: 'UniverseNotFoundError' });
  expect(state.stories.size).toBe(0);
  expect(state.members.size).toBe(0);
});

describe('standalone dice settings', () => {
  it('exports the exact hidden audience values accepted by the schema', async () => {
    const { DICE_HIDDEN_AUDIENCES, diceHiddenAudienceSchema } = await import('./stories');
    expect(diceHiddenAudienceSchema.options).toEqual(DICE_HIDDEN_AUDIENCES);
    for (const value of DICE_HIDDEN_AUDIENCES) expect(diceHiddenAudienceSchema.safeParse(value).success).toBe(true);
    expect(diceHiddenAudienceSchema.safeParse('other').success).toBe(false);
  });
  const config = { checks: { force: { entityType: 'hero', fieldKey: 'power', scale: 1, offset: 0 } } };
  async function setup() {
    const api = await import('./stories');
    const story = await api.createStory(OWNER, { title: 'Dice', contentRating: 'teen' });
    return { api, id: story.id };
  }
  it('validates through the registry before calling the settings RPC', async () => {
    const { api, id } = await setup();
    for (const [model, value] of [['unknown', {}], ['single_die', {}], ['none', { extra: true }], [null, {}]] as const) {
      await expect(api.setStoryResolution(id, OWNER, model, value)).rejects.toMatchObject({ code: 'invalid' });
    }
    expect(state.resolutionCalls).toHaveLength(0);
    await api.setStoryResolution(id, OWNER, 'single_die', config);
    expect(state.resolutionCalls[0]).toMatchObject({ p_actor_id: OWNER, p_model: 'single_die', p_config: { sides: 20, checks: config.checks } });
    expect(await api.getStoryDiceSettings(id, OWNER)).toMatchObject({ model: 'single_die', hiddenAudience: 'gm_only', readOnly: false });
    await api.setStoryResolution(id, OWNER, null, null);
    expect(await api.getStoryDiceSettings(id, OWNER)).toMatchObject({ model: 'none', config: {} });
  });
  it('maps pinned-story and active-turn refusals without database text', async () => {
    const { api, id } = await setup();
    state.stories.get(id)!.universe_id = UNIVERSE;
    await expect(api.setStoryResolution(id, OWNER, 'none', {})).rejects.toMatchObject({ code: 'conflict' });
    state.stories.get(id)!.universe_version = 1;
    expect(await api.getStoryDiceSettings(id, OWNER)).toMatchObject({ model: 'none', readOnly: true });
    state.stories.get(id)!.universe_id = null; state.resolutionError = 'DR409';
    const error = await api.setStoryResolution(id, OWNER, 'none', {}).catch(error => error);
    expect(error.code).toBe('conflict'); expect(error.message).not.toContain('SECRET');
  });
  it.each(['owner', 'gm'])('allows %s to merge the future hidden audience without changing other settings', async role => {
    const { api, id } = await setup(); state.members.set(`${id}:${OWNER}`, { role });
    const row = state.stories.get(id)!; row.turn_config = { active_mode: 'sequential', dice: { futureKey: 7 } };
    await api.setStoryDiceHiddenAudience(id, OWNER, 'all_members');
    expect(state.stories.get(id)!.turn_config).toEqual({ active_mode: 'sequential', dice: { futureKey: 7, hiddenAudience: 'all_members' } });
    expect(await api.getStoryDiceSettings(id, OWNER)).toMatchObject({ hiddenAudience: 'all_members' });
  });
  it.each(['player', 'spectator', null])('rejects %s writes and invalid audience values', async role => {
    const { api, id } = await setup();
    if (role) state.members.set(`${id}:${OWNER}`, { role }); else state.members.clear();
    await expect(api.setStoryDiceHiddenAudience(id, OWNER, 'all_members')).rejects.toMatchObject({ code: 'forbidden' });
    await expect(api.setStoryResolution(id, OWNER, 'none', {})).rejects.toMatchObject({ code: 'forbidden' });
    expect(state.stories.get(id)!.turn_config).toEqual({});
    await expect(api.setStoryDiceHiddenAudience(id, OWNER, 'everyone')).rejects.toMatchObject({ code: 'invalid' });
  });
});


describe('new-story pass defaults (model-call-reduction 0.2)', () => {
  it.each([
    ['blank', {}],
    ['premise-shaped (local preset)', { useLocalModelPreset: true }],
  ] as const)('a %s story is created with the batch gatekeeper and no other pass key', async (_name, extra) => {
    const { createStory } = await import('@/lib/engine/stories');
    const story = await createStory(OWNER, { title: 'New', contentRating: 'teen', ...extra });
    expect(story.modelConfig.passes).toEqual({ gatekeeper: 'batch' });
    expect(story.modelConfig.passes).not.toHaveProperty('retrieval');
  });

  it('a guided (universe) story gets the same default', async () => {
    const { createStory } = await import('@/lib/engine/stories');
    const story = await createStory(OWNER, { title: 'Guided', contentRating: 'teen', universeId: UNIVERSE });
    expect(story.modelConfig.passes).toEqual({ gatekeeper: 'batch' });
  });

  it('an explicit per_action survives', async () => {
    const { createStory } = await import('@/lib/engine/stories');
    const story = await createStory(OWNER, { title: 'Explicit', contentRating: 'teen', modelConfig: { passes: { gatekeeper: 'per_action' } } });
    expect(story.modelConfig.passes).toEqual({ gatekeeper: 'per_action' });
  });

  it('no existing-story path calls the helper', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join, relative } = await import('node:path');
    const callers: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full);
        else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && name !== 'roles.ts') {
          if (readFileSync(full, 'utf8').includes('withNewStoryPassDefaults(')) callers.push(relative(process.cwd(), full).replaceAll(String.fromCharCode(92), '/'));
        }
      }
    };
    walk(join(process.cwd(), 'src'));
    expect(callers).toEqual(['src/lib/engine/stories.ts']);
  });
});
