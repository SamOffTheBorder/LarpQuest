import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_IMAGE_STYLE, withImageStyle } from '@/lib/engine/image-style';

/**
 * Manga-panel image generation against a fake database + fake media gateway.
 * Invariants under test: illustration is off by default and only an
 * owner/gm can toggle it; generation is queued only when both a prompt
 * exists and the flag is enabled; success/failure write to the image's own
 * row without ever touching the chapter or the prompt queue; regeneration
 * writes fresh projected prompts; non-members cannot read.
 */

const state = vi.hoisted(() => ({
  calls: [] as { prompt: string; referenceImages?: unknown; aspectRatio?: string }[],
  refs: [] as { name: string; bytes: Uint8Array; contentType: string }[],
  snapshots: [] as string[][],
  payerCalls: [] as unknown[][],
  keyUsers: [] as string[],
  apiKey: 'test-key',
  promptOutput: ['fresh public scene'] as string[],
  members: new Map<string, string>(), // `${storyId}:${userId}` -> role
  stories: new Map<string, Record<string, unknown>>(),
  chapters: new Map<string, Record<string, unknown>>(),
  chapterImages: new Map<string, Record<string, unknown>>(),
  uploads: [] as { bucket: string; path: string }[],
  imageBehavior: 'succeed' as 'succeed' | 'throw' | 'quota' | 'null429',
  skipFailure: '' as '' | 'returned' | 'rejected',
  skipAttempts: [] as string[],
  usageRows: [] as unknown[],
  failStoryReadWhenQueued: false,
  structuredCalls: 0,
  promptGenCalls: 0,
  imageInsertErrors: [] as unknown[],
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
  callStructured: async (_deps: unknown, args: { schema: { parse: (value: unknown) => unknown } }) => (state.structuredCalls++, {
    data: args.schema.parse({ prompts: state.promptOutput }), resolvedModel: 'text-model', usedFallbackModel: false,
  }),
}));

vi.mock('@/lib/engine/image-prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/engine/image-prompts')>();
  return { ...actual, generatePrompts: (...args: Parameters<typeof actual.generatePrompts>) => { state.promptGenCalls++; return actual.generatePrompts(...args); } };
});

vi.mock('@/lib/engine/character-refs-loader', () => ({
  loadCharacterReferences: async () => state.refs,
}));

vi.mock('@/lib/ai/media-gateway', () => ({
  generateImage: async (_deps: unknown, args: { prompt: string }) => {
    state.calls.push(args);
    state.snapshots.push([...state.chapterImages.values()].map((row) => row.status as string));
    if (state.imageBehavior === 'null429') {
      const { generateImage } = await vi.importActual<typeof import('@/lib/ai/media-gateway')>('@/lib/ai/media-gateway');
      return generateImage({ openRouterApiKey: 'key', videoProviderApiKey: '', budget: { assertWithinBudget: async () => {} }, usage: { record: async (row) => { state.usageRows.push(row); } }, fetchImpl: vi.fn(async () => new Response('null', { status: 429 })) }, { modelConfig: null, prompt: args.prompt, storyId: 'story-1' });
    }
    if (state.imageBehavior === 'quota') throw Object.assign(new Error('Image generation failed (429).'), { status: 429 });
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
      not() {
        return { then(resolve: (v: { data: unknown[]; error: null }) => void) { resolve({ data: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }, { id: 'p4' }], error: null }); } };
      },
      // Awaiting a list select (autoIllustrateChapter's existing-images guard).
      then(resolve: (v: { data: unknown; error: null }) => void) {
        if (table === 'chapter_images') {
          const rows = [...state.chapterImages.values()].filter((row) => row.chapter_id === filters.chapter_id);
          resolve({ data: rows, error: null });
        } else {
          resolve({ data: null, error: null });
        }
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
          if (state.failStoryReadWhenQueued && state.chapterImages.size > 0) return { data: null, error: { message: 'story read failed' } };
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

            const isSkip = table === 'chapter_images' && values.error === 'Skipped: image quota reached.';
            if (isSkip) state.skipAttempts.push(value as string);
            const failure = isSkip && state.skipAttempts.length === 1 ? state.skipFailure : '';
            if (table === 'chapter_images' && !failure) {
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
              then(resolve: (v: { error: { message: string } | null }) => void, reject: (e: Error) => void) {
                if (failure === 'rejected') reject(new Error('skip rejected'));
                else resolve({ error: failure === 'returned' ? { message: 'skip returned error' } : null });
              },
            };
          },
        };
      },
      insert(values: Record<string, unknown>) {
        return {
          // Awaiting insert directly (no select), as recordAutoFailure does.
          then(resolve: (v: { error: null }) => void) {
            if (table === 'chapter_images') {
              const id = `image-${state.chapterImages.size + 1}`;
              state.chapterImages.set(id, { id, status: 'queued', storage_path: null, error: null, created_at: new Date().toISOString(), ...values });
              state.imageInsertErrors.push(values.error ?? null);
            }
            resolve({ error: null });
          },
          select() {
            return {
              async single() {
                if (table === 'chapter_images') {
                  const id = `image-${state.chapterImages.size + 1}`;
                  const row = { id, status: 'queued', storage_path: null, error: null, created_at: new Date().toISOString(), ...values };
                  state.chapterImages.set(id, row);
                  state.imageInsertErrors.push(values.error ?? null);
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
  autoIllustrateChapter,
  generateChapterImage,
  setImageStyle,
  isChapterGenerating,
} = await import('@/lib/engine/chapter-illustration');

const STYLE_PREFIX = withImageStyle(DEFAULT_IMAGE_STYLE, '');
const styled = (scene: string) => withImageStyle(DEFAULT_IMAGE_STYLE, scene);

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
  state.refs = [];
  state.snapshots.length = 0;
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
  state.skipFailure = '';
  state.skipAttempts = [];
  state.usageRows = [];
  state.failStoryReadWhenQueued = false;
  state.structuredCalls = 0;
  state.promptGenCalls = 0;
  state.imageInsertErrors.length = 0;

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
  it('stops queued renders after quota failure and marks them retryable', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.imageBehavior = 'quota';
    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['one', 'two', 'three']));
    expect(state.calls.length).toBeLessThanOrEqual(2);
    expect([...state.chapterImages.values()].filter((row) => row.error === 'Skipped: image quota reached.')).toEqual([expect.objectContaining({ status: 'failed' })]);
  });

  it('preserves null-body 429 status, records usage, and stops the batch', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.imageBehavior = 'null429';
    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['one', 'two', 'three', 'four']));
    expect(state.calls).toHaveLength(2);
    expect(state.usageRows).toHaveLength(2);
    expect([...state.chapterImages.values()].filter((row) => row.error === 'Skipped: image quota reached.')).toEqual([expect.objectContaining({ status: 'failed' }), expect.objectContaining({ status: 'failed' })]);
  });

  it.each(['returned', 'rejected'] as const)('continues settling after a %s skip failure and surfaces it', async (failure) => {
    await setIllustrationEnabled(STORY, OWNER, true); state.imageBehavior = 'quota'; state.skipFailure = failure;
    await expect(queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['one', 'two', 'three', 'four', 'five']))).rejects.toThrow(/Failed to settle quota-skipped images/);
    expect(state.skipAttempts).toHaveLength(3);
    expect([...state.chapterImages.values()].filter((row) => row.error === 'Skipped: image quota reached.' && row.status === 'failed')).toHaveLength(2);
  });

  it('continues a larger batch after non-quota errors', async () => {
    await setIllustrationEnabled(STORY, OWNER, true); state.imageBehavior = 'throw';
    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['one', 'two', 'three', 'four']));
    expect(state.calls).toHaveLength(4);
    expect([...state.chapterImages.values()].every((row) => row.status === 'failed' && row.error === 'image generation failed')).toBe(true);
  });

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
    expect(state.calls.every((call) => call.aspectRatio === '3:2')).toBe(true);
    for (const row of state.chapterImages.values()) {
      expect(row.status).toBe('complete');
      expect(row.storage_path).toContain(STORY);
    }
  });

  it('sends character references and their name line with the render', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.refs = [{ name: 'Mira Test', bytes: new Uint8Array([1]), contentType: 'image/png' }];

    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['Mira Test at the gate']));

    expect(state.calls[0]!.referenceImages).toEqual(state.refs);
    expect(state.calls[0]!.prompt).toContain('Mira Test at the gate');
    expect(state.calls[0]!.prompt).toContain('Character reference: image 1 is Mira Test.');
  });

  it('renders exactly as before when no references are found', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['an empty gate']));

    expect(state.calls[0]!.prompt).toBe(styled('an empty gate'));
    expect(state.calls[0]).not.toHaveProperty('referenceImages');
  });

  it('queues every row before any render starts', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['one', 'two', 'three']));

    expect(state.snapshots).toHaveLength(3);
    for (const snapshot of state.snapshots) expect(snapshot).toHaveLength(3);
    expect(state.snapshots[0]).toEqual(['queued', 'queued', 'queued']);
  });

  it('marks a row failed when the render throws before its own try block', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    const prompts = await freshPrompts(['one', 'two']);
    state.failStoryReadWhenQueued = true;

    await queueChapterIllustration(CHAPTER, STORY, prompts);

    const rows = [...state.chapterImages.values()];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.status).toBe('failed');
      expect(row.error).toContain('Failed to read story');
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
    expect(state.calls).toEqual([expect.objectContaining({ prompt: styled('fresh public scene') })]);
    expect(state.chapters.get(CHAPTER)!.image_prompts).toEqual(['fresh public scene']);
  });

  it('is owner/gm gated', async () => {
    await expect(regenerateChapterImages(CHAPTER, PLAYER)).rejects.toThrow();
  });

  it('generates fresh prompts when the chapter has no stored prompts', async () => {
    state.chapters.set(CHAPTER, { ...state.chapters.get(CHAPTER), image_prompts: null });

    await setIllustrationEnabled(STORY, OWNER, true);
    await regenerateChapterImages(CHAPTER, OWNER);
    expect(state.calls[0]?.prompt).toBe(styled('fresh public scene'));
  });
});


describe('autoIllustrateChapter', () => {
  it('does nothing when the illustration flag is off', async () => {
    await autoIllustrateChapter(CHAPTER, STORY);

    expect(state.chapterImages.size).toBe(0);
    expect(state.calls).toEqual([]);
    expect(state.structuredCalls).toBe(0);
    expect(state.promptGenCalls).toBe(0);
  });

  it('queues and renders once when the flag is on, from fresh public prompts', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    await autoIllustrateChapter(CHAPTER, STORY);

    expect(state.chapterImages.size).toBe(1);
    expect([...state.chapterImages.values()][0]?.status).toBe('complete');
    expect(state.chapters.get(CHAPTER)!.image_prompts).toEqual(['fresh public scene']);
    expect(state.calls).toHaveLength(1);
  });

  it('generates nothing for a hidden chapter', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapters.get(CHAPTER)!.hidden_at = '2026-11-25T00:00:00Z';

    await autoIllustrateChapter(CHAPTER, STORY);

    expect(state.chapterImages.size).toBe(0);
    expect(state.calls).toEqual([]);
    expect(state.structuredCalls).toBe(0);
  });

  it('logs a failure instead of throwing into publication', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapters.delete(CHAPTER);
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await expect(autoIllustrateChapter(CHAPTER, STORY)).resolves.toBeUndefined();
      expect(error).toHaveBeenCalledWith('auto chapter illustration failed', expect.objectContaining({ chapterId: CHAPTER }));
      const rows = [...state.chapterImages.values()];
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ status: 'failed', prompt: 'Image generation failed' });
      expect(String(rows[0]?.error)).toContain('Image generation failed');
    } finally { error.mockRestore(); }
  });

  it('does not start a second batch for a chapter that already has images', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    await autoIllustrateChapter(CHAPTER, STORY);
    await autoIllustrateChapter(CHAPTER, STORY);

    expect(state.chapterImages.size).toBe(1);
    expect(state.calls).toHaveLength(1);
  });

  it('does not start a second batch for a concurrent double call', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);

    await Promise.all([autoIllustrateChapter(CHAPTER, STORY), autoIllustrateChapter(CHAPTER, STORY)]);

    expect(state.chapterImages.size).toBe(1);
    expect(state.calls).toHaveLength(1);
  });

  it('skips a chapter that already has a queued row', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapterImages.set('old', { id: 'old', chapter_id: CHAPTER, story_id: STORY, prompt: 'x', status: 'queued', storage_path: null, error: null });

    await autoIllustrateChapter(CHAPTER, STORY);

    expect(state.chapterImages.size).toBe(1);
    expect(state.calls).toEqual([]);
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
    expect(state.calls[0]?.prompt).toBe(styled('A public scene.'));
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

const OLD = new Date(Date.now() - 20 * 60_000).toISOString();
const RETRY_MARKER = 'Retry of a stalled image batch.';
const seedStale = (id: string, error: string | null = null) =>
  state.chapterImages.set(id, { id, chapter_id: CHAPTER, story_id: STORY, prompt: 'Image generation failed', status: 'queued', storage_path: null, error, created_at: OLD });
const seedFresh = (id: string) =>
  state.chapterImages.set(id, { id, chapter_id: CHAPTER, story_id: STORY, prompt: 'x', status: 'queued', storage_path: null, error: null, created_at: new Date().toISOString() });

describe('art style', () => {
  it('prepends the default style exactly once, before the scene', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['Gon, a slim boy, at the gate']));
    const prompt = state.calls[0]!.prompt;
    expect(prompt.startsWith(STYLE_PREFIX)).toBe(true);
    expect(prompt.split('Art style:')).toHaveLength(2);
    expect(prompt).toContain('Gon, a slim boy, at the gate');
  });

  it('uses the story style from turn_config.media.style', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    await setImageStyle(STORY, OWNER, '  Soft watercolor  ');
    await queueChapterIllustration(CHAPTER, STORY, await freshPrompts(['a gate']));
    expect(state.calls[0]!.prompt).toBe('Art style: Soft watercolor.\nAspect ratio: 3:2 landscape.\n\na gate');
  });

  it('is owner/gm only, validates length, and resets on empty', async () => {
    await expect(setImageStyle(STORY, PLAYER, 'x')).rejects.toThrow();
    await expect(setImageStyle(STORY, OWNER, 'x'.repeat(301))).rejects.toThrow();
    await setImageStyle(STORY, OWNER, 'Oil paint');
    expect((state.stories.get(STORY)?.turn_config as { media: { style: string } }).media.style).toBe('Oil paint');
    await setImageStyle(STORY, OWNER, '   ');
    expect((state.stories.get(STORY)?.turn_config as { media?: { style?: string } }).media?.style).toBeUndefined();
  });
});

describe('stale queued recovery', () => {
  it('re-runs a stale queued row once on the auto path, never deleting it', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    seedStale('stale');
    await autoIllustrateChapter(CHAPTER, STORY);
    expect(state.chapterImages.get('stale')?.status).toBe('failed');
    expect(state.chapterImages.size).toBe(2);
    expect(state.calls).toHaveLength(1);
    expect([...state.chapterImages.values()].at(-1)?.status).toBe('complete');
  });

  it('re-runs once when a partly finished batch has one stalled row beside a complete one', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    state.chapterImages.set('done', { id: 'done', chapter_id: CHAPTER, story_id: STORY, prompt: 'x', status: 'complete', storage_path: 'p', error: null, created_at: OLD });
    seedStale('stale');
    await autoIllustrateChapter(CHAPTER, STORY);
    expect(state.chapterImages.get('stale')?.status).toBe('failed');
    expect(state.chapterImages.get('done')?.status).toBe('complete');
    expect(state.calls.length).toBeGreaterThan(0);
    expect(state.imageInsertErrors.length).toBeGreaterThan(0);
    expect(state.imageInsertErrors.every((e) => e === RETRY_MARKER)).toBe(true);
  });

  it('marks a stale row of an already-retried batch failed and does not re-run on the auto path', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    seedStale('again', RETRY_MARKER);
    await autoIllustrateChapter(CHAPTER, STORY);
    const row = state.chapterImages.get('again');
    expect(row?.status).toBe('failed');
    expect(String(row?.error)).toMatch(/stalled again/i);
    expect(state.chapterImages.size).toBe(1);
    expect(state.calls).toEqual([]);
    expect(state.structuredCalls).toBe(0);
  });

  it('manual regenerate refuses while a fresh queued row exists', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    seedFresh('fresh');
    await expect(regenerateChapterImages(CHAPTER, OWNER)).rejects.toThrow(/already generating/);
    expect(state.calls).toEqual([]);
    expect(state.chapterImages.size).toBe(1);
  });

  it('manual regenerate re-runs after a stale row and keeps the stale row as failed', async () => {
    await setIllustrationEnabled(STORY, OWNER, true);
    seedStale('stale');
    await regenerateChapterImages(CHAPTER, OWNER);
    expect(state.chapterImages.get('stale')?.status).toBe('failed');
    expect(state.calls).toHaveLength(1);
  });

  it('isChapterGenerating ignores stale rows and counts fresh ones', async () => {
    seedStale('stale');
    expect(await isChapterGenerating(CHAPTER)).toBe(false);
    seedFresh('fresh');
    expect(await isChapterGenerating(CHAPTER)).toBe(true);
  });
});
