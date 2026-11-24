import { randomBytes } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODEL_ROLES, resolveModel, type ModelConfig } from '@/lib/ai/roles';

/**
 * The per-role model override action: sets several roles, clears blanks,
 * ignores unknown form fields, and refuses a non-owner/GM.
 */

process.env.ENCRYPTION_MASTER_KEY = randomBytes(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.OPENROUTER_API_KEY ??= 'platform-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const state = vi.hoisted(() => ({
  role: 'owner' as string | null,
  modelConfig: {} as ModelConfig,
  saved: null as ModelConfig | null,
  savedFormat: null as string | null,
  turnStatus: null as string | null,
}));

vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));
vi.mock('@/lib/engine/turns', () => ({ getLiveTurn: async () => state.turnStatus ? { status: state.turnStatus } : null }));
vi.mock('@/lib/ai/openrouter-models', () => ({ listFreeModels: async () => [] }));
vi.mock('@/lib/ai/ollama-models', () => ({ listLocalModels: async () => [] }));

vi.mock('@/lib/engine/stories', () => ({
  getStory: async () => {
    if (state.role === null) throw new Error('Story not found.');
    return { modelConfig: state.modelConfig };
  },
  updateStoryModelConfig: async (_id: string, _uid: string, config: ModelConfig) => {
    if (state.role !== 'owner' && state.role !== 'gm') {
      throw new Error('Story not found.');
    }
    state.saved = config;
    return { modelConfig: config };
  },
}));

vi.mock('@/lib/engine/mode-switching', () => ({
  setChapterFormat: async (_id: string, _uid: string, format: string) => {
    if (state.role !== 'owner' && state.role !== 'gm') {
      throw new Error('Story not found.');
    }
    if (format !== 'standard' && format !== 'campaign') {
      throw new Error('Unknown chapter format.');
    }
    state.savedFormat = format;
  },
}));

const {
  applyRecommendedModelFallbackAction,
  applyAllFreeOpenRouterProfileAction,
  updateModelOverridesAction,
  updateChapterFormatAction,
  resetModelDefaultsAction,
  applyPerformanceProfileAction,
  applyLocalModelProfileAction,
} = await import('@/app/stories/[storyId]/settings-actions');

function form(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  state.role = 'owner';
  state.modelConfig = {};
  state.saved = null;
  state.savedFormat = null;
  state.turnStatus = null;
});

describe('tier settings', () => {
  const strict = 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M';
  const text = 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M';
  const fastFree = { researcher: 'openrouter/free', arc_planner: 'openrouter/free', beat_checker: 'openrouter/free', premise: 'openrouter/free', narrator: 'openrouter/free', validator: 'openrouter/free', extractor: 'openrouter/free', summarizer: 'openrouter/free', gatekeeper: 'openrouter/free', moderator: 'openrouter/free' };
  const allFree = { researcher: 'openrouter/free', arc_planner: 'openrouter/free', beat_checker: 'openrouter/free', premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: 'openrouter/free', extractor: 'openrouter/free', summarizer: 'openrouter/free', gatekeeper: 'openrouter/free', moderator: 'openrouter/free' };
  const local = { researcher: strict, arc_planner: strict, beat_checker: strict, premise: strict, character_designer: strict, world_builder: strict, narrator: text, validator: strict, extractor: text, summarizer: text, gatekeeper: strict, moderator: text };
  const fast = { researcher: strict, arc_planner: 'anthropic/claude-haiku-4.5', beat_checker: 'anthropic/claude-haiku-4.5', premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: strict, extractor: text, summarizer: text, gatekeeper: strict, moderator: strict };
  const defaults: Record<string, string> = { researcher: 'anthropic/claude-opus-4.1', arc_planner: 'anthropic/claude-haiku-4.5', beat_checker: 'anthropic/claude-haiku-4.5', premise: 'anthropic/claude-sonnet-4.5', character_designer: 'anthropic/claude-sonnet-4.5', world_builder: 'anthropic/claude-sonnet-4.5', narrator: 'anthropic/claude-sonnet-4.5', validator: 'anthropic/claude-haiku-4.5', extractor: 'anthropic/claude-haiku-4.5', summarizer: 'anthropic/claude-haiku-4.5', gatekeeper: 'anthropic/claude-sonnet-4.5', embedder: 'openai/text-embedding-3-small', moderator: 'anthropic/claude-haiku-4.5', illustrator: 'google/gemini-2.5-flash-image', videographer: 'kling-v2.1' };
  const inputs: ModelConfig[] = [{}, { narrator: 'custom/slow', embedder: 'custom/embed', videographer: 'custom/video' }, local, { tiers: { writer: 'custom/writer', judge: 'custom/judge' }, narrator: 'custom/explicit' }];
  it.each([
    ['fast-free', applyPerformanceProfileAction, { profile: 'fast-free' }, fastFree],
    ['all-free', applyAllFreeOpenRouterProfileAction, {}, allFree],
    ['local', applyLocalModelProfileAction, {}, local],
    ['reset', resetModelDefaultsAction, {}, fast],
  ] as const)('replaces every prior config with the HEAD %s profile', async (_name, action, fields, expected) => {
    for (const input of inputs) {
      state.modelConfig = input;
      const result = await action('story-1', { status: 'idle' }, form(fields));
      expect(result.status).toBe('success');
      expect(result.message).toContain('tier and role choices were replaced');
      expect(state.saved).toEqual(expected);
      expect(state.saved).not.toHaveProperty('tiers');
      for (const role of MODEL_ROLES) expect(resolveModel(role, state.saved).model).toBe((expected as Record<string, string>)[role] ?? defaults[role]);
    }
  });
  it('rejects a newly submitted known text model for illustrator', async () => {
    const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({ illustrator: 'anthropic/claude-sonnet-4.5' }));
    expect(result.status).toBe('error');
    expect(state.saved).toBeNull();
  });
  it('accepts an unverified artist and preserves an unchanged legacy artist value', async () => {
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ illustrator: 'custom/image' }))).status).toBe('idle');
    state.modelConfig = { illustrator: 'anthropic/claude-sonnet-4.5' };
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ illustrator: 'anthropic/claude-sonnet-4.5' }))).status).toBe('idle');
  });
  it('preserves explicit roles and hidden keys when saving a tier', async () => {
    state.modelConfig = { narrator: 'custom/narrator', embedder: 'embedding/model', videographer: 'video/model' };
    const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({ 'tier.writer': 'custom/writer' }));
    expect(result.status).toBe('idle');
    expect(state.saved).toEqual({ ...state.modelConfig, tiers: { writer: 'custom/writer' } });
  });
  it('refuses a profile change during a locked turn', async () => {
    state.turnStatus = 'locked';
    const result = await resetModelDefaultsAction('story-1', { status: 'idle' }, form({}));
    expect(result.status).toBe('error');
    expect(state.saved).toBeNull();
  });
  it('rejects a player changing a tier', async () => {
    state.role = 'player';
    const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({ 'tier.writer': 'custom/writer' }));
    expect(result.status).toBe('error');
    expect(state.saved).toBeNull();
  });
  it('clears only the selected tier roles', async () => {
    state.modelConfig = { narrator: 'custom/writer', validator: 'custom/validator', videographer: 'video/model' };
    const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({ clearTierOverrides: 'writer' }));
    expect(result.status).toBe('idle');
    expect(state.saved).toEqual({ validator: 'custom/validator', videographer: 'video/model' });
  });
});

describe('updateChapterFormatAction', () => {
  it.each(['owner', 'gm'])('allows a %s to save campaign format', async (role) => {
    state.role = role;
    const result = await updateChapterFormatAction(
      'story-1',
      { status: 'idle' },
      form({ chapterFormat: 'campaign' }),
    );
    expect(result.status).toBe('idle');
    expect(state.savedFormat).toBe('campaign');
  });

  it.each(['player', 'spectator'])('rejects a %s', async (role) => {
    state.role = role;
    const result = await updateChapterFormatAction(
      'story-1',
      { status: 'idle' },
      form({ chapterFormat: 'campaign' }),
    );
    expect(result.status).toBe('error');
    expect(state.savedFormat).toBeNull();
  });
});

describe('updateModelOverridesAction', () => {
  it('sets several roles', async () => {
    const result = await updateModelOverridesAction(
      'story-1',
      { status: 'idle' },
      form({ narrator: 'a/narrator:free', gatekeeper: 'b/gate:free' }),
    );
    expect(result.status).toBe('idle');
    expect(state.saved).toEqual({ narrator: 'a/narrator:free', gatekeeper: 'b/gate:free' });
  });

  it('clears a role when its field is blank', async () => {
    state.modelConfig = { narrator: 'old/model', extractor: 'keep/model' };
    await updateModelOverridesAction(
      'story-1',
      { status: 'idle' },
      form({ narrator: '', extractor: 'keep/model' }),
    );
    expect(state.saved).toEqual({ extractor: 'keep/model' });
  });

  it('ignores a form field that is not a configurable role', async () => {
    await updateModelOverridesAction(
      'story-1',
      { status: 'idle' },
      form({ narrator: 'a/model', embedder: 'should/be-ignored', bogus: 'x' }),
    );
    expect(state.saved).toEqual({ narrator: 'a/model' });
  });

  it('returns an error for a non-owner/GM', async () => {
    state.role = 'player';
    const result = await updateModelOverridesAction(
      'story-1',
      { status: 'idle' },
      form({ narrator: 'a/model' }),
    );
    expect(result.status).toBe('error');
    expect(state.saved).toBeNull();
  });
});

describe('resetModelDefaultsAction', () => {
  it('replaces existing explicit overrides with fast defaults', async () => {
    state.modelConfig = { narrator: 'custom/slow', extractor: 'custom/slow' };

    const result = await resetModelDefaultsAction('story-1', { status: 'idle' }, form({}));

    expect(result.status).toBe('success');
    expect(state.saved?.narrator).toBe('openrouter/free');
    expect(state.saved?.extractor).toBe('ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M');
    expect(state.saved?.validator).toContain('ollama/huihui_ai/dolphin3-abliterated');
  });

  it('rejects a non-owner/GM', async () => {
    state.role = 'player';
    const result = await resetModelDefaultsAction('story-1', { status: 'idle' }, form({}));
    expect(result.status).toBe('error');
    expect(state.saved).toBeNull();
  });
});

describe('applyRecommendedModelFallbackAction', () => {
  it('changes only the affected configurable role', async () => {
    state.modelConfig = {
      narrator: 'retired/model:free',
      validator: 'ollama/dolphin3:latest',
    };

    const result = await applyRecommendedModelFallbackAction('story-1', 'narrator');

    expect(result.status).toBe('success');
    expect(state.saved).toEqual({
      narrator: 'openrouter/free',
      validator: 'ollama/dolphin3:latest',
    });
  });

  it('rejects non-configurable roles and non-owner/GM users', async () => {
    expect((await applyRecommendedModelFallbackAction('story-1', 'embedder')).status).toBe('error');

    state.role = 'player';
    expect((await applyRecommendedModelFallbackAction('story-1', 'narrator')).status).toBe('error');
    expect(state.saved).toBeNull();
  });
});

describe('applyAllFreeOpenRouterProfileAction', () => {
  it('sets every configurable text role to the free OpenRouter router', async () => {
    const result = await applyAllFreeOpenRouterProfileAction('story-1', { status: 'idle' }, form({}));

    expect(result.status).toBe('success');
    expect(state.saved?.narrator).toBe('openrouter/free');
    expect(state.saved?.validator).toBe('openrouter/free');
    expect(state.saved?.arc_planner).toBe('openrouter/free');
  });

  it('rejects a non-owner/GM', async () => {
    state.role = 'player';

    expect((await applyAllFreeOpenRouterProfileAction('story-1', { status: 'idle' }, form({}))).status).toBe('error');
    expect(state.saved).toBeNull();
  });
});
