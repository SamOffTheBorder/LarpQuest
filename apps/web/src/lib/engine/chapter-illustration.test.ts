import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Manga-panel image generation against a fake database + fake media gateway.
 * Invariants under test: illustration is off by default and only an
 * owner/gm can toggle it; generation is queued only when both a prompt
 * exists and the flag is enabled; success/failure write to the image's own
 * row without ever touching the chapter or the prompt queue; regeneration
 * writes fresh projected prompts; non-members cannot read.
 */

const state = vi.hoisted(() => ({
  calls: [] as { prompt: string }[],
  payerCalls: [] as unknown[][],
  keyUsers: [] as string[],
  apiKey: 'test-key',
  promptOutput: ['fresh public scene'] as string[],
  members: new Map<string, string>(), // `${storyId}:${userId}` -> role
  stories: new Map<string, Record<string, unknown>>(),
  chapters: new Map<string, Record<string, unknown>>(),
  chapterImages: new Map<string, Record<string, unknown>>(),
  uploads: [] as { bucket: string; path: string }[],
  imageBehavior: 'succeed' as 'succeed' | 'throw',
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveUserApiKey: async (userId: string) => { state.keyUsers.push(userId); return { key: state.apiKey, source: 'owner' }; },
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key' }),
  clientEnv: {},
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: (...args: unknown[]) => { state.payerCalls.push(['usage', ...args]); return { record: async () => {} }; },
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: (...args: unknown[]) => { state.payerCalls.push(['budget', ...args]); return { assertWithinBudget: async () => {} }; },
}));

vi.mock('@/lib/ai/gateway', () => ({
  callStructured: async (_deps: unknown, args: { schema: { parse: (value: unknown) => unknown } }) => ({
    data: args.schema.parse({ prompts: state.promptOutput }), resolvedModel: 'text-model', usedFallbackModel: false,
  }),
}));

vi.mock('@/lib/ai/media-gateway', () => ({
  generateImage: async (_deps: unknown, args: { prompt: string }) => {
    state.calls.push(args);
    if (state.imageBehavior === 'throw') {
      throw new Error('image generation failed');
    }
    return {
      imageBytes: new Uint8Array([1, 2, 3]),
      contentType: 'image/png',
      resolvedModel: 'm',
      usedFallbackModel: false,
    };
  },
}));

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const filters: Record<string, unknown> = {};

    const builder = {
      select() {
        return builder;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        return builder;
      },
      async maybeSingle() {
        if (table === 'story_members') {
          const role = state.members.get(`${filters.story_id}:${filters.user_id}`);
          return { data: role !== undefined ? { role } : null, error: null };
        }
        return { data: null, error: null };
      },
      async single() {
        if (table === 'stories') {
          const story = state.stories.get(filters.id as string);
          return { data: story ?? null, error: story === undefined ? { message: 'not found' } : null };
        }
        if (table === 'chapters') {
          const chapter = state.chapters.get(filters.id as string);
          return { data: chapter ?? null, error: chapter === undefined ? { message: 'not found' } : null };
        }
        if (table === 'chapter_images') {
          const row = state.chapterImages.get(filters.id as string);
          if (row === undefined) {
            return { data: null, error: { message: 'not found' } };
          }
          const chapter = state.chapters.get(row.chapter_id as string) ?? {};
          return { data: { ...row, chapters: chapter }, error: null };
        }
        return { data: null, error: null };
      },
      update(values: Record<string, unknown>) {
        return {
          eq(_column: string, value: unknown) {
            let updatedRow: Record<string, unknown> | undefined;

            if (table === 'chapter_images') {
              const existing = state.chapterImages.get(value as string);
              if (existing !== undefined) {
                updatedRow = { ...existing, ...values };
                state.chapterImages.set(value as string, updatedRow);
              }
            }
            if (table === 'chapters') {
              const existing = state.chapters.get(value as string);
              if (existing) state.chapters.set(value as string, { ...existing, ...values });
            }
            if (table === 'stories') {
              const existing = state.stories.get(value as string);
              if (existing !== undefined) {
                updatedRow = { ...existing, ...values };
                state.stories.set(value as string, updatedRow);
              }
            }

            return {
              select() {
                return {
                  async single() {
                    return { data: updatedRow ?? null, error: null };
                  },
                };
              },
              async then(resolve: (v: { error: null }) => void) {
                resolve({ error: null });
              },
            };
          },
        };
      },
      insert(values: Record<string, unknown>) {
        return {
          select() {
            return {
              async single() {
                if (table === 'chapter_images') {
                  const id = `image-${state.chapterImages.size + 1}`;
                  const row = { id, status: 'queued', storage_path: null, error: null, ...values };
                  state.chapterImages.set(id, row);
                  return { data: { id }, error: null };
                }
                return { data: null, error: null };
              },
            };
          },
        };
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      storage: {
        from: (bucket: string) => ({
          async upload(path: string) {
            state.uploads.push({ bucket, path });
            return { data: { path }, error: null };
          },
        }),
      },
    }),
  };
});

const {
  setIllustrationEnabled,
  isIllustrationEnabled,
  queueChapterIllustration,
  regenerateChapterImages,
  generateChapterImage,
} = await import('@/lib/engine/chapter-illustration');

const STORY = 'story-1';
const CHAPTER = 'chapter-1';
const OWNER = 'owner-1';
const PLAYER = 'player-1';

async function freshPrompts(prompts: string[]) {
  state.promptOutput = prompts;
  const { generatePrompts } = await import('./image-prompts');
  const batch = await generatePrompts(CHAPTER, STORY);
  // These unit tests isolate renderer attribution; generation is covered separately.
  state.payerCalls.length = 0;
  state.keyUsers.length = 0;
  if (batch === null) throw new Error('Test requires illustration enabled.');
  return batch;
}

beforeEach(() => {
  state.calls.length = 0;
  state.payerCalls.length = 0;
  state.keyUsers.length = 0;
  state.apiKey = 'test-key';
  state.promptOutput = ['fresh public scene'];
  state.members.clear();
  state.stories.clear();
  state.chapters.clear();
  state.chapterImages.clear();
  state.uploads.length = 0;
  state.imageBehavior = 'succeed';

  state.members.set(`${STORY}:${OWNER}`, 'owner');
  state.members.set(`${STORY}:${PLAYER}`, 'player');
  state.stories.set(STORY, { id: STORY, owner_id: OWNER, turn_config: {}, model_config: null });
  state.chapters.set(CHAPTER, { id: CHAPTER, story_id: STORY, prose: 'text', image_prompts: ['a scene'] });
});

describe('illustration opt-in', () => {
  it('is disabled by default', () => {
    expect(isIllustrationEnabled(state.stories.get(STORY)?.turn_config as Record<string, unknown>)).toBe(false);
  });

  it('owner can enable it', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    expect(isIllustrationEnabled(state.stories.get(STORY)?.turn_config as Record<string, unknown>)).toBe(true);
  });

  it('player cannot toggle it', async () => {
    await expect(setIllustrationEnabled(STORY, PLAYER, true)).rejects.toThrow();
    expect(isIllustrationEnabled(state.stories.get(STORY)?.turn_config as Record<string, unknown>)).toBe(false);
  });

  it('preserves unrelated turn_config keys', async () => {
    state.stories.set(STORY, { ...state.stories.get(STORY), turn_config: { active_mode: 'action' } });

    await setIllustrationEnabled(STORY, OWNER, true);

    const config = state.stories.get(STORY)?.turn_config as Record<string, unknown>;
    expect(config.active_mode).toBe('action');
    expect(isIllustrationEnabled(config)).toBe(true);
  });
});

describe('queueChapterIllustration', () => {
  it('does nothing when illustration is disabled', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    const prompts = await freshPrompts(['a scene']);
    await setIllustrationEnabled(STORY, OWNER, false);
    await queueChapterIllustration(CHAPTER, STORY, prompts);

    expect(state.chapterImages.size).toBe(0);
  });

  it('queues and generates one row per prompt when enabled', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['scene one', 'scene two']));

    expect(state.chapterImages.size).toBe(2);
    for (const row of state.chapterImages.values()) {
      expect(row.status).toBe('complete');
      expect(row.storage_path).toContain(STORY);
    }
  });

  it('marks a row failed without throwing when generation fails', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.imageBehavior = 'throw';

    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['scene one']));

    const row = [...state.chapterImages.values()][0];
    expect(row?.status).toBe('failed');
    expect(row?.error).toContain('image generation failed');
  });
});

describe('generateChapterImage', () => {
  it('uploads to storage and marks the row complete', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapterImages.set('image-x', {
      id: 'image-x',
      chapter_id: CHAPTER,
      story_id: STORY,
      prompt: 'a scene',
      status: 'queued',
      storage_path: null,
      error: null,
    });

    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['fresh public scene']));

    expect([...state.chapterImages.values()].at(-1)?.status).toBe('complete');
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]?.bucket).toBe('chapter-images');
  });
});

describe('regenerateChapterImages', () => {
  it('regenerates fresh prompts without sending or copying legacy strings', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapters.get(CHAPTER)!.image_prompts = ['The visitor is secretly SYNTHETIC_SECRET.'];
    await regenerateChapterImages(CHAPTER, OWNER);

    expect(state.chapterImages.size).toBe(1);
    expect([...state.chapterImages.values()][0]?.prompt).toBe('fresh public scene');
    expect(state.calls).toEqual([expect.objectContaining({ prompt: 'fresh public scene' })]);
    expect(state.chapters.get(CHAPTER)!.image_prompts).toEqual(['fresh public scene']);
  });

  it('is owner/gm gated', async () => {
    await expect(regenerateChapterImages(CHAPTER, PLAYER)).rejects.toThrow();
  });

  it('generates fresh prompts when the chapter has no stored prompts', async () => {
    state.chapters.set(CHAPTER, { ...state.chapters.get(CHAPTER), image_prompts: null });

    await setIllustrationEnabled(STORY, OWNER, true);
    await regenerateChapterImages(CHAPTER, OWNER);
    expect(state.calls[0]?.prompt).toBe('fresh public scene');
  });
});


describe('render payer and privacy boundary', () => {
  async function seed() {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapterImages.set('pending', { id: 'pending', chapter_id: CHAPTER, story_id: STORY,
      prompt: "**GM note:** SECRET_NOTE\n\nA public scene.", status: 'queued', storage_path: null, error: null });
  }

  it('rechecks the current owner and charges their key, usage and budget', async () => {
    await seed();
    state.stories.set(STORY, { ...state.stories.get(STORY), owner_id: 'new-owner' });
    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['A public scene.']));
    expect([...state.chapterImages.values()].at(-1)?.status).toBe('complete');
    expect(state.keyUsers).toEqual(['new-owner']);
    expect(state.payerCalls).toEqual([['usage', STORY, 'new-owner'], ['budget', STORY, 'new-owner']]);
    expect(state.calls[0]?.prompt).toBe('A public scene.');
  });

  it('refuses a queued render when the owner is missing without calling the provider', async () => {
    await seed();
    state.stories.set(STORY, { ...state.stories.get(STORY), owner_id: null });
    const result = await generateChapterImage('pending');
    expect(result.status).toBe('failed');
    expect(result.error).toContain('requires a story owner');
    expect(state.calls).toEqual([]);
    expect(state.keyUsers).toEqual([]);
    expect(state.payerCalls).toEqual([]);
  });

  it('refuses a queued render if illustration was disabled after queueing', async () => {
    await seed();
    await setIllustrationEnabled(STORY, OWNER, false);
    expect((await generateChapterImage('pending')).status).toBe('failed');
    expect(state.calls).toEqual([]);
  });
});


it('refuses image render dispatch with a missing API key', async () => {
  await setIllustrationEnabled(STORY, OWNER, true);
  const prompts = await freshPrompts(['A public scene.']);
  state.apiKey = '';
  await queueChapterIllustration(CHAPTER, STORY, prompts);
  const row = [...state.chapterImages.values()][0];
  expect(row?.status).toBe('failed');
  expect(row?.error).toContain('requires an API key');
  expect(state.calls).toEqual([]);
});


it('refuses an unverified legacy render and records a reason without copying or sending its prompt', async () => {
  await setIllustrationEnabled(STORY, OWNER, true);
  state.chapterImages.set('legacy', { id: 'legacy', chapter_id: CHAPTER, story_id: STORY,
    prompt: 'The visitor is secretly SYNTHETIC_SECRET.', status: 'queued', storage_path: null, error: null });
  const result = await generateChapterImage('legacy');
  expect(result.status).toBe('failed');
  expect(result.error).toMatch(/provenance/i);
  expect(state.calls).toEqual([]);
  expect(state.chapterImages.size).toBe(1);
});


it('refuses stored strings at the queue boundary before creating any new row', async () => {
  await setIllustrationEnabled(STORY, OWNER, true);
  await expect(queueChapterIllustration(CHAPTER, STORY, ['SYNTHETIC_SECRET'])).rejects.toThrow(/provenance/);
  expect(state.calls).toEqual([]);
  expect(state.chapterImages.size).toBe(0);
});

it('consumes a batch even when its first render fails, refusing another dispatch', async () => {
  await setIllustrationEnabled(STORY, OWNER, true);
  const prompts = await freshPrompts(['A public scene.']);
  state.imageBehavior = 'throw';
  await queueChapterIllustration(CHAPTER, STORY, prompts);
  expect([...state.chapterImages.values()][0]?.status).toBe('failed');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    await expect(queueChapterIllustration(CHAPTER, STORY, prompts)).rejects.toThrow(/consumed/);
    expect(warn).toHaveBeenCalledWith('chapter illustration refused', expect.objectContaining({ reason: expect.stringMatching(/consumed/) }));
    expect(state.calls).toHaveLength(1);
    expect(state.chapterImages.size).toBe(1);
  } finally { warn.mockRestore(); }
});


it('refuses a used batch with a recorded reason even after illustration is disabled', async () => {
  await setIllustrationEnabled(STORY, OWNER, true);
  const prompts = await freshPrompts(['A public scene.']);
  await queueChapterIllustration(CHAPTER, STORY, prompts);
  await setIllustrationEnabled(STORY, OWNER, false);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    await expect(queueChapterIllustration(CHAPTER, STORY, prompts)).rejects.toThrow(/consumed/);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(state.calls).toHaveLength(1);
    expect(state.chapterImages.size).toBe(1);
  } finally { warn.mockRestore(); }
});
