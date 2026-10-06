import { randomBytes } from 'node:crypto';

import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  modelConfig: {} as Record<string, string>,
  saved: null as Record<string, string> | null,
  savedFormat: null as string | null,
}));

vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));

vi.mock('@/lib/engine/stories', () => ({
  getStory: async () => {
    if (state.role === null) throw new Error('Story not found.');
    return { modelConfig: state.modelConfig };
  },
  updateStoryModelConfig: async (_id: string, _uid: string, config: Record<string, string>) => {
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
  it('restores the fast hybrid StoryForge defaults', async () => {
    state.modelConfig = { narrator: 'custom/slow', extractor: 'custom/slow' };

    const result = await resetModelDefaultsAction('story-1', { status: 'idle' }, form({}));

    expect(result.status).toBe('success');
    expect(state.saved?.narrator).toBe('openrouter/free');
    expect(state.saved?.extractor).toContain('ollama/huihui_ai/qwen3-abliterated');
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
