import { randomBytes } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MODEL_ROLES, resolveModel, type ModelConfig } from '@/lib/ai/roles';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RoleModelPicker } from './role-model-picker';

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
  diceWrites: [] as unknown[][],
  diceError: null as Error | null,
}));

vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));
vi.mock('@/lib/engine/turns', () => ({ getLiveTurn: async () => state.turnStatus ? { status: state.turnStatus } : null }));
vi.mock('@/lib/ai/openrouter-models', () => ({ listFreeModels: async () => [] }));
vi.mock('@/lib/ai/ollama-models', () => ({ listLocalModels: async () => [] }));

vi.mock('@/lib/engine/stories', () => ({
  setStoryResolution: async (...args: unknown[]) => {
    if (state.diceError) throw state.diceError;
    state.diceWrites.push(args);
  },
  setStoryDiceHiddenAudience: async (...args: unknown[]) => {
    if (state.diceError) throw state.diceError;
    state.diceWrites.push(args);
  },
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
  applyClaudeSubscriptionProfileAction,
} = await import('@/app/stories/[storyId]/settings-actions');

function form(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

describe('Claude subscription settings', () => {
  it.each([{}, { model: 'opus', effort: 'high' }])('preserves artist tier for preset %o', async (fields) => {
    state.modelConfig = { tiers: { artist: 'custom/image', writer: 'custom/text' } };
    const before = resolveModel('illustrator', state.modelConfig).model;
    expect((await applyClaudeSubscriptionProfileAction('story-1', { status: 'idle' }, form(fields))).status).toBe('success');
    expect(state.saved?.tiers).toEqual({ artist: 'custom/image' });
    expect(resolveModel('illustrator', state.saved).model).toBe(before);
    expect(state.saved?.illustrator).toBeUndefined();
  });
  it.each([{ model: '', effort: 'turbo' }, { effort: 'high' }, { model: 'unlisted' }, { model: 'opus', effort: 'turbo' }])('rejects invalid preset fields %o', async (fields) => {
    expect(await applyClaudeSubscriptionProfileAction('story-1', { status: 'idle' }, form(fields))).toEqual({ status: 'error', message: 'Choose a Claude subscription model and effort.' });
    expect(state.saved).toBeNull();
  });
  it.each(['model', 'effort'])('rejects non-string %s', async (field) => {
    const data = form(field === 'effort' ? { model: 'opus' } : {});
    data.set(field, new Blob(['bad']), 'bad.txt');
    expect(await applyClaudeSubscriptionProfileAction('story-1', { status: 'idle' }, data)).toEqual({ status: 'error', message: 'Choose a Claude subscription model and effort.' });
    expect(state.saved).toBeNull();
  });
  it('renders a saved listed model with its effort selected and keeps unlisted IDs custom', () => {
    const picker = (current: string, role = 'narrator') => renderToStaticMarkup(createElement(RoleModelPicker, { role, label: role, current, effectiveModel: 'fallback/model', freeModels: [], localModels: [] }));
    expect(picker('claude-code/opus@high')).toContain('value="claude-code/opus@high"');
    expect(picker('claude-code/opus@high')).toContain('<option value="high" selected="">high</option>');
    expect(picker('claude-code/custom-id@low')).toContain('value="claude-code/custom-id@low"');
    expect(picker('', 'tier.artist')).not.toContain('Claude subscription (this computer)');
  });
  it.each([{}, { model: 'opus', effort: 'high' }])('preserves media and switches with preset %o', async (fields) => {
    state.modelConfig = { embedder: 'keep/embed', illustrator: 'keep/image', videographer: 'keep/video', passes: { gatekeeper: 'batch', canon: 'combined', validator: 'compact' } };
    const result = await applyClaudeSubscriptionProfileAction('story-1', { status: 'idle' }, form(fields));
    expect(result.status).toBe('success');
    const { CONFIGURABLE_TEXT_ROLES, claudeSubscriptionModelConfig } = await import('@/lib/ai/roles');
    const expected = 'model' in fields ? claudeSubscriptionModelConfig({ model: 'opus', effort: 'high' }) : claudeSubscriptionModelConfig();
    for (const role of [...CONFIGURABLE_TEXT_ROLES, 'premise'] as const) expect(state.saved?.[role]).toBe(expected[role]);
    for (const key of ['embedder', 'illustrator', 'videographer', 'passes'] as const) expect(state.saved?.[key]).toEqual(state.modelConfig[key]);
  });
  it('refuses a player', async () => {
    state.role = 'player';
    expect((await applyClaudeSubscriptionProfileAction('story-1', { status: 'idle' }, form({}))).status).toBe('error');
    expect(state.saved).toBeNull();
  });
  it('rejects an invalid custom Claude value with the parser message', async () => {
    const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({ narrator: 'claude-code/sonnet@turbo' }));
    expect(result).toEqual({ status: 'error', message: 'Invalid Claude subscription model.' });
    expect(state.saved).toBeNull();
  });
  it.each(['claude-code/opus@high', 'claude-code/opus'])('saves %s only for narrator', async (value) => {
    state.modelConfig = { validator: 'keep/model' };
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ narrator: value }));
    expect(state.saved).toEqual({ validator: 'keep/model', narrator: value });
  });
});

beforeEach(() => {
  state.role = 'owner';
  state.modelConfig = {};
  state.saved = null;
  state.savedFormat = null;
  state.turnStatus = null;
  state.diceWrites = [];
  state.diceError = null;
});

describe('tier settings', () => {
  const strict = 'ollama/huihui_ai/dolphin3-abliterated:8b-llama3.1-q4_K_M';
  const text = 'ollama/huihui_ai/qwen3-abliterated:14b-q4_K_M';
  const fastFree = { researcher: 'openrouter/free', arc_planner: 'openrouter/free', beat_checker: 'openrouter/free', premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: 'openrouter/free', extractor: 'openrouter/free', summarizer: 'openrouter/free', voice_caster: 'openrouter/free', gatekeeper: 'openrouter/free', moderator: 'openrouter/free' };
  const allFree = { researcher: 'openrouter/free', arc_planner: 'openrouter/free', beat_checker: 'openrouter/free', premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: 'openrouter/free', extractor: 'openrouter/free', summarizer: 'openrouter/free', gatekeeper: 'openrouter/free', moderator: 'openrouter/free', voice_caster: 'openrouter/free' };
  const local = { researcher: strict, arc_planner: strict, beat_checker: strict, premise: strict, character_designer: strict, world_builder: strict, narrator: text, validator: strict, extractor: text, summarizer: text, gatekeeper: strict, moderator: text, voice_caster: text };
  const fast = { researcher: strict, arc_planner: 'anthropic/claude-haiku-4.5', beat_checker: 'anthropic/claude-haiku-4.5', premise: 'openrouter/free', character_designer: 'openrouter/free', world_builder: 'openrouter/free', narrator: 'openrouter/free', validator: strict, extractor: text, summarizer: text, gatekeeper: strict, moderator: strict, voice_caster: text };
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


describe('Gatekeeper pass switch', () => {
  it.each(['owner', 'gm'])('lets %s set and clear the switch', async (role) => {
    state.role = role;
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'batch' }));
    expect(state.saved?.passes).toEqual({ gatekeeper: 'batch' });
    state.modelConfig = state.saved!;
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'per_action' }));
    expect(state.saved).not.toHaveProperty('passes');
  });
  it('keeps the canon key when the Gatekeeper switch is turned on and off, and drops passes only when empty', async () => {
    state.modelConfig = { passes: { canon: 'combined' } };
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'batch' }));
    expect(state.saved?.passes).toEqual({ canon: 'combined', gatekeeper: 'batch' });
    state.modelConfig = state.saved!;
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'per_action' }));
    expect(state.saved?.passes).toEqual({ canon: 'combined' });
    state.modelConfig = { passes: { gatekeeper: 'batch' } };
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'per_action' }));
    expect(state.saved).not.toHaveProperty('passes');
  });
  it('refuses a player and rejects unknown switch values', async () => {
    state.role = 'player';
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'batch' }))).status).toBe('error');
    expect(state.saved).toBeNull();
    state.role = 'owner';
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'auto' }))).status).toBe('error');
    expect(state.saved).toBeNull();
  });
  it('keeps the switch when applying any profile or clearing tier overrides', async () => {
    state.modelConfig = { narrator: 'custom/old', tiers: { judge: 'custom/judge' }, passes: { gatekeeper: 'batch' } };
    for (const action of [applyAllFreeOpenRouterProfileAction, applyLocalModelProfileAction, resetModelDefaultsAction, applyPerformanceProfileAction]) {
      await action('story-1', { status: 'idle' }, form({ profile: 'fast-free' }));
      expect(state.saved?.passes).toEqual({ gatekeeper: 'batch' });
    }
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ clearTierOverrides: 'judge' }));
    expect(state.saved?.passes).toEqual({ gatekeeper: 'batch' });
  });
  it('preserves a config without passes when the switch field is absent or off', async () => {
    state.modelConfig = { narrator: 'custom/writer' };
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({}));
    expect(state.saved).toEqual(state.modelConfig);
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ gatekeeperPass: 'per_action' }));
    expect(state.saved).toEqual(state.modelConfig);
  });
});

describe('dice settings actions', () => {
  it('passes the session actor, parsed config and audience without trusting form actor fields', async () => {
    const { updateStoryResolutionAction, updateStoryDiceAudienceAction } = await import('./settings-actions');
    await expect(updateStoryResolutionAction('story-1', { status: 'idle' }, form({ resolutionModel: 'none', resolutionConfig: '{}', actorId: 'spoof' }))).resolves.toMatchObject({ status: 'success' });
    await expect(updateStoryDiceAudienceAction('story-1', { status: 'idle' }, form({ hiddenAudience: 'gm_only', actorId: 'spoof' }))).resolves.toMatchObject({ status: 'success' });
    expect(state.diceWrites).toEqual([['story-1', 'user-1', 'none', {}], ['story-1', 'user-1', 'gm_only']]);
  });
  it('clears an empty model only with an empty config', async () => {
    const { updateStoryResolutionAction } = await import('./settings-actions');
    await expect(updateStoryResolutionAction('story-1', { status: 'idle' }, form({ resolutionModel: '', resolutionConfig: '' }))).resolves.toMatchObject({ status: 'success' });
    expect(state.diceWrites).toEqual([['story-1', 'user-1', null, null]]);
    await expect(updateStoryResolutionAction('story-1', { status: 'idle' }, form({ resolutionModel: '', resolutionConfig: '{}' }))).resolves.toMatchObject({ status: 'error' });
    expect(state.diceWrites).toHaveLength(1);
  });
  it('rejects invalid form/JSON and safely handles service failures', async () => {
    const { updateStoryResolutionAction, updateStoryDiceAudienceAction } = await import('./settings-actions');
    for (const fields of [{}, { resolutionModel: 'none', resolutionConfig: 'broken JSON' }]) {
      await expect(updateStoryResolutionAction('story-1', { status: 'idle' }, form(fields))).resolves.toMatchObject({ status: 'error' });
    }
    expect(state.diceWrites).toHaveLength(0);
    state.diceError = new Error('SECRET SQL faces target');
    const failed = await updateStoryDiceAudienceAction('story-1', { status: 'idle' }, form({ hiddenAudience: 'all_members' }));
    expect(failed.status).toBe('error'); expect(failed.message).not.toContain('SECRET');
    const { DiceServiceError } = await import('@/lib/engine/dice');
    state.diceError = new DiceServiceError('forbidden');
    expect(await updateStoryResolutionAction('story-1', { status: 'idle' }, form({ resolutionModel: 'none', resolutionConfig: '{}' }))).toMatchObject({ status: 'error', message: state.diceError.message });
  });
});


it('removes a refused hidden override and reports it while preserving other hidden keys', async () => {
  state.modelConfig = { embedder: 'TYPESAFE/JEV-ROUTER', videographer: 'keep/video', narrator: 'ordinary/writer' };
  const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({ narrator: 'ordinary/new' }));
  expect(result.status).toBe('success');
  expect(result.message).toMatch(/embedder/i);
  expect(state.saved).toEqual({ narrator: 'ordinary/new', videographer: 'keep/video' });
});


it('does not silently remove a refused visible role override', async () => {
  state.modelConfig = { narrator: 'TYPESAFE/JEV-ROUTER', embedder: 'keep/embedding' };
  const result = await updateModelOverridesAction('story-1', { status: 'idle' }, form({}));
  expect(result.status).toBe('error');
  expect(state.saved).toBeNull();
});

describe('Validator pass switch', () => {
  it('stores compact, removes standard, and preserves other switches', async () => {
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ validatorPass: 'compact' }));
    expect(state.saved?.passes).toEqual({ validator: 'compact' });
    state.modelConfig = { passes: { validator: 'compact', gatekeeper: 'batch', canon: 'combined' } };
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ validatorPass: 'standard' }));
    expect(state.saved?.passes).toEqual({ gatekeeper: 'batch', canon: 'combined' });
  });
  it('rejects invalid values and retains compact through profile application', async () => {
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ validatorPass: 'invalid' }))).status).toBe('error');
    state.modelConfig = { passes: { validator: 'compact' } };
    await applyPerformanceProfileAction('story-1', { status: 'idle' }, form({ profile: 'fast-free' }));
    expect(state.saved?.passes).toEqual({ validator: 'compact' });
  });
});

describe('New pass keys (model-call-reduction 5.2)', () => {
  const fields = [
    ['validatorRulesPass', 'validator_rules', 'code_assist', 'model'],
    ['moderationPass', 'moderation', 'prefilter', 'model'],
    ['postPublishPass', 'post_publish', 'bookkeeper', 'separate'],
  ] as const;

  it.each(fields)('%s stores a non-default value and deletes the key at its default', async (field, key, value, def) => {
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ [field]: value }));
    expect(state.saved?.passes).toEqual({ [key]: value });
    state.modelConfig = state.saved!;
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ [field]: def }));
    expect(state.saved).not.toHaveProperty('passes');
  });

  it('stores retrieval vector explicitly instead of deleting it', async () => {
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ retrievalPass: 'vector' }));
    expect(state.saved?.passes).toEqual({ retrieval: 'vector' });
    state.modelConfig = state.saved!;
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ retrievalPass: 'fts' }));
    expect(state.saved?.passes).toEqual({ retrieval: 'fts' });
  });

  it('preserves hidden and other keys when none of the new fields are submitted', async () => {
    state.modelConfig = { passes: { canon: 'combined', gatekeeper: 'batch', post_publish: 'bookkeeper' } };
    await updateModelOverridesAction('story-1', { status: 'idle' }, form({ retrievalPass: 'hybrid' }));
    expect(state.saved?.passes).toEqual({ canon: 'combined', gatekeeper: 'batch', post_publish: 'bookkeeper', retrieval: 'hybrid' });
  });

  it('refuses a player and rejects unknown values', async () => {
    state.role = 'player';
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ retrievalPass: 'fts' }))).status).toBe('error');
    expect(state.saved).toBeNull();
    state.role = 'owner';
    expect((await updateModelOverridesAction('story-1', { status: 'idle' }, form({ moderationPass: 'nope' }))).status).toBe('error');
    expect(state.saved).toBeNull();
  });
});
