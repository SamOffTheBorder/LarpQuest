import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The invariant under test: image prompt generation runs strictly after
 * publication and can never affect it. The only field this worker is allowed
 * to change is chapters.image_prompts (on success) — publication fields are
 * untouched on every path, success or failure, same discipline as the
 * extraction worker.
 */

const state = vi.hoisted(() => ({
  story: {} as Record<string, unknown>,
  images: new Map<string, Record<string, unknown>>(),
  rendered: [] as string[],
  echoInput: false,
  realTextGateway: false,
  usageEntries: [] as { payer: unknown[]; entry: unknown }[],
  entityReads: 0,
  playerCharacters: 0,
  systemPrompts: [] as string[],
  textRoles: [] as string[],
  payerCalls: [] as unknown[][],
  keyUsers: [] as string[],
  apiKey: 'test-key',
  queue: new Map<string, Record<string, unknown>>(),
  chapters: new Map<string, Record<string, unknown>>(),
  entities: new Map<string, Record<string, unknown>>(),
  chapterWrites: [] as Record<string, unknown>[],
  illustratorBehavior: 'succeed' as 'succeed' | 'throw' | 'malformed',
  capturedPrompts: [] as string[],
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/engine/membership', () => ({ requireRole: vi.fn(async () => 'owner') }));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
  resolveUserApiKey: async (userId: string) => { state.keyUsers.push(userId); return { key: state.apiKey, source: 'owner' }; },
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key', WORKER_SECRET: 'test-secret' }),
  clientEnv: {},
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: (...args: unknown[]) => { state.payerCalls.push(['usage', ...args]); return { record: async (entry: unknown) => { state.usageEntries.push({ payer: args, entry }); } }; },
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: (...args: unknown[]) => { state.payerCalls.push(['budget', ...args]); return { assertWithinBudget: async () => {} }; },
}));

vi.mock('@/lib/ai/media-gateway', () => ({
  generateImage: async (_deps: unknown, args: { prompt: string }) => {
    state.rendered.push(args.prompt);
    return { imageBytes: new Uint8Array([1]), contentType: 'image/png' };
  },
}));

vi.mock('@/lib/ai/gateway', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/gateway')>('@/lib/ai/gateway');

  return {
    ...actual,
    callStructured: async (_deps: import('@/lib/ai/gateway').GatewayDeps, args: { userPrompt: string; systemPrompt?: string; role: string }) => {
      if (state.realTextGateway) {
        return actual.callStructured({ ..._deps, timeoutMs: 1000, fetchImpl: vi.fn().mockImplementation(async () => new Response(JSON.stringify({
          choices: [{ message: { content: '{"prompts":[]}' } }],
          usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.02 },
        }))) }, args as never);
      }
      state.capturedPrompts.push(args.userPrompt);
      state.systemPrompts.push(args.systemPrompt ?? '');
      state.textRoles.push(args.role);

      if (state.illustratorBehavior === 'throw') {
        throw new Error('illustrator call failed');
      }

      if (state.illustratorBehavior === 'malformed') {
        throw new actual.StructuredOutputError('summarizer', 2, 'not json', new Error('bad'));
      }

      return {
        data: { prompts: [state.echoInput ? args.userPrompt : 'A lone figure stands atop a rain-slicked rooftop at dusk.'] },
        resolvedModel: 'm',
        usedFallbackModel: false,
      };
    },
  };
});

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const builder = {
      _filters: {} as Record<string, unknown>,
      _playerCount: false,
      _columns: '',
      select(columns: string) {
        builder._columns = columns;
        return builder;
      },
      eq(column: string, value: unknown) {
        builder._filters[column] = value;
        return builder;
      },
      insert(values: Record<string, unknown>) {
        const id = `image-${state.images.size}`;
        state.images.set(id, { id, ...values });
        return { select: () => ({ single: async () => ({ data: { id }, error: null }) }) };
      },
      not() {
        builder._playerCount = true;
        return builder;
      },
      in() { return builder; },
      order() { return builder; },
      update(values: Record<string, unknown>) {
        if (table === 'chapter_images') {
          return { eq: (_column: string, id: string) => {
            const updated = { ...state.images.get(id), ...values };
            state.images.set(id, updated);
            return { select: () => ({ single: async () => ({ data: updated, error: null }) }) };
          } };
        }
        if (table === 'chapters') {
          state.chapterWrites.push(values);
        }

        const updateBuilder = {
          _eq: {} as Record<string, unknown>,
          eq(column: string, value: unknown) {
            updateBuilder._eq[column] = value;
            return updateBuilder;
          },
          then(resolve: (v: { error: null }) => void) {
            const id = updateBuilder._eq.id as string;
            const store = table === 'chapters' ? state.chapters : state.queue;
            const existing = store.get(id);

            if (existing !== undefined) {
              store.set(id, { ...existing, ...values });
            }

            resolve({ error: null });
          },
        };

        return updateBuilder;
      },
      async single() {
        if (table === 'chapters') {
          return { data: state.chapters.get(builder._filters.id as string), error: null };
        }

        if (table === 'stories') {
          return { data: state.story, error: null };
        }

        if (table === 'chapter_images') return { data: state.images.get(builder._filters.id as string), error: null };
        return { data: null, error: null };
      },
      then(resolve: (v: { data: unknown[]; error: null }) => void) {
        if (table === 'entities' && builder._playerCount) {
          resolve({ data: Array.from({ length: state.playerCharacters }, (_, i) => ({ id: `pc-${i}` })), error: null });
          return;
        }
        if (table === 'entities') {
          state.entityReads += 1;
          resolve({ data: [...state.entities.values()].map((entity) => Object.fromEntries(builder._columns.split(',').map((key) => key.trim()).filter((key) => key in entity).map((key) => [key, entity[key]]))), error: null });
          return;
        }

        resolve({ data: [], error: null });
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      storage: { from: () => ({ upload: async () => ({ error: null }) }) },
      async rpc(name: string) {
        if (name === 'claim_image_prompt_job') {
          const job = [...state.queue.values()].find((row) => row.status === 'queued');
          if (job === undefined) {
            return { data: null, error: null };
          }
          state.queue.set(job.id as string, { ...job, status: 'claimed' });
          return { data: job, error: null };
        }

        return { data: null, error: null };
      },
    }),
    createClient: async () => ({}),
  };
});

const CHAPTER = 'chapter-1';
const STORY = 'story-1';
const JOB = 'job-1';

beforeEach(() => {
  state.story = { model_config: null, owner_id: 'owner-1', turn_config: { media: { illustration: true } } };
  state.images.clear();
  state.rendered.length = 0;
  state.echoInput = false;
  state.realTextGateway = false;
  state.usageEntries.length = 0;
  state.entityReads = 0;
  state.playerCharacters = 0;
  state.systemPrompts.length = 0;
  state.textRoles.length = 0;
  state.payerCalls.length = 0;
  state.keyUsers.length = 0;
  state.apiKey = 'test-key';
  state.queue.clear();
  state.chapters.clear();
  state.entities.clear();
  state.chapterWrites.length = 0;
  state.illustratorBehavior = 'succeed';
  state.capturedPrompts.length = 0;

  state.chapters.set(CHAPTER, {
    id: CHAPTER,
    story_id: STORY,
    prose: 'They walked to the harbor as the storm broke.',
    entity_ids: ['entity-1'],
    published_at: '2026-08-13T00:00:00Z',
    turn_id: 'turn-1',
    image_prompts: null,
  });

  state.entities.set('entity-1', {
    id: 'entity-1',
    story_id: STORY,
    type: 'character',
    name: 'Kestrel',
    data: {},
  });

  state.queue.set(JOB, {
    id: JOB,
    chapter_id: CHAPTER,
    story_id: STORY,
    status: 'queued',
  });
});

describe('image prompt worker', () => {
  it('writes generated prompts to chapters.image_prompts on success', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    const outcome = await runOneImagePromptGeneration();

    expect(outcome.claimed).toBe(true);
    expect(outcome.promptCount).toBe(1);
    expect(state.chapters.get(CHAPTER)?.image_prompts).toEqual([
      'A lone figure stands atop a rain-slicked rooftop at dusk.',
    ]);
  });

  it('never touches publication fields on success', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    await runOneImagePromptGeneration();

    for (const write of state.chapterWrites) {
      expect(write.prose).toBeUndefined();
      expect(write.published_at).toBeUndefined();
      expect(write.turn_id).toBeUndefined();
    }
  });

  it('leaves the chapter published and image_prompts unset when the illustrator call fails', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    state.illustratorBehavior = 'throw';

    await expect(runOneImagePromptGeneration()).rejects.toThrow('illustrator call failed');

    const chapter = state.chapters.get(CHAPTER);
    expect(chapter?.prose).toBe('They walked to the harbor as the storm broke.');
    expect(chapter?.published_at).toBe('2026-08-13T00:00:00Z');
    expect(chapter?.image_prompts).toBeNull();
  });

  it('leaves the chapter published when the illustrator returns unparseable output', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    state.illustratorBehavior = 'malformed';

    await expect(runOneImagePromptGeneration()).rejects.toThrow(/failed validation/);

    const chapter = state.chapters.get(CHAPTER);
    expect(chapter?.image_prompts).toBeNull();
  });

  it('queues the job as failed rather than deleting it, so it can be retried', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    state.illustratorBehavior = 'throw';
    await expect(runOneImagePromptGeneration()).rejects.toThrow();

    expect(state.queue.has(JOB)).toBe(true);
    expect(state.queue.get(JOB)?.status).toBe('failed');
  });

  it('reports an empty queue rather than throwing', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    state.queue.clear();

    const outcome = await runOneImagePromptGeneration();

    expect(outcome.claimed).toBe(false);
  });
});

describe('image prompt system prompt instructs consistent character appearance', () => {
  it('instructs carrying over build, race, and hair from entity data', async () => {
    const { IMAGE_PROMPT_SYSTEM_PROMPT } = await import('@/lib/engine/image-prompts');

    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/build/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/race or species/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/hair/i);
  });

  it('instructs carrying over identity and depicting gear/equipment state', async () => {
    const { IMAGE_PROMPT_SYSTEM_PROMPT } = await import('@/lib/engine/image-prompts');

    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/identity/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/gear, equipment, or clothing/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/without their/i);
  });

  it('instructs allowing mid-fight moments while staying physically plausible', async () => {
    const { IMAGE_PROMPT_SYSTEM_PROMPT } = await import('@/lib/engine/image-prompts');

    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/middle of the exchange/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/anatomically and\s+physically plausible/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/impossible poses/i);
  });
});

describe('image prompt generation is genre-agnostic', () => {
  it('succeeds identically for a power-system entity and a knowledge-only entity', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');

    state.entities.set('entity-1', {
      id: 'entity-1',
      story_id: STORY,
      type: 'character',
      name: 'Ashfall Vigil',
      data: { abilities: [{ name: 'pyrokinesis' }], powerLevel: 7 },
    });

    const powerOutcome = await runOneImagePromptGeneration();
    expect(powerOutcome.claimed).toBe(true);

    state.queue.set(JOB, { id: JOB, chapter_id: CHAPTER, story_id: STORY, status: 'queued' });
    state.chapters.set(CHAPTER, { ...state.chapters.get(CHAPTER), image_prompts: null });
    state.entities.set('entity-1', {
      id: 'entity-1',
      story_id: STORY,
      type: 'character',
      name: 'Archivist Wren',
      data: { knownFacts: ['the letter was forged'], suspicionLevel: 'low' },
    });

    const knowledgeOutcome = await runOneImagePromptGeneration();
    expect(knowledgeOutcome.claimed).toBe(true);

    // Same code path produced both — no branch keyed on either shape.
    expect(state.capturedPrompts).toHaveLength(2);
  });
});


describe('image prompt privacy and payer boundary', () => {
  it('excludes GM/private/unknown-field sentinels from intercepted text, stored and rendered prompts', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.chapters.set(CHAPTER, { ...state.chapters.get(CHAPTER),
      prose: "**GM note on this chapter's shape:** SECRET_NOTE\n\nThe gate opens." });
    state.entities.set('entity-1', { ...state.entities.get('entity-1'),
      data: { gm_secret: 'SECRET_FIELD', canon: 'PRIVATE_CANON', description: 'UNKNOWN_FIELD' } });
    state.entities.set('foreign', { id: 'foreign', story_id: 'other', name: 'FOREIGN_ENTITY', type: 'character' });
    state.chapters.set(CHAPTER, { ...state.chapters.get(CHAPTER), entity_ids: ['entity-1', 'foreign'] });
    // Echoing the whole text input makes any input leak observable downstream.
    state.echoInput = true;
    await runOneImagePromptGeneration();
    expect(state.capturedPrompts).toHaveLength(1);
    expect(state.rendered).toHaveLength(1);
    for (const value of [state.capturedPrompts, state.chapters.get(CHAPTER)?.image_prompts,
      [...state.images.values()].map((image) => image.prompt), state.rendered]) {
      expect(JSON.stringify(value)).not.toMatch(/SECRET_NOTE|SECRET_FIELD|PRIVATE_CANON|UNKNOWN_FIELD|FOREIGN_ENTITY/);
      expect(JSON.stringify(value)).toContain('The gate opens.');
    }
    expect(state.capturedPrompts[0]).toContain('Kestrel');
  });

  it('empty touched ids do not send any entities to the text call', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.chapters.set(CHAPTER, { ...state.chapters.get(CHAPTER), entity_ids: [] });
    await runOneImagePromptGeneration();
    expect(state.capturedPrompts[0]).not.toContain('Kestrel');
    expect(state.entityReads).toBe(0);
  });

  it('declares summarizer and uses the current owner key, usage and budget for text and render', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.story.owner_id = 'new-owner';
    await runOneImagePromptGeneration();
    expect(state.textRoles).toEqual(['summarizer']);
    expect(state.keyUsers).toEqual(['new-owner', 'new-owner']);
    expect(state.payerCalls).toEqual([
      ['usage', STORY, 'new-owner'], ['budget', STORY, 'new-owner'],
      ['usage', STORY, 'new-owner'], ['budget', STORY, 'new-owner'],
    ]);
  });

  it('refuses text and render when the story owner is missing', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.story.owner_id = null;
    await expect(runOneImagePromptGeneration()).rejects.toThrow(/requires a story owner/);
    expect(state.capturedPrompts).toEqual([]);
    expect(state.rendered).toEqual([]);
    expect(state.keyUsers).toEqual([]);
  });

  it('makes no text or render call when illustration is disabled', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.story.turn_config = {};
    state.chapters.get(CHAPTER)!.image_prompts = ['existing prompt'];
    expect(await runOneImagePromptGeneration()).toMatchObject({ skipped: true });
    expect(state.chapters.get(CHAPTER)!.image_prompts).toEqual(['existing prompt']);
    expect(state.chapterWrites).toEqual([]);
    expect(state.capturedPrompts).toEqual([]);
    expect(state.rendered).toEqual([]);
  });
});

describe('hidden chapters', () => {
  it('makes no model call for a hidden chapter and settles the queue item as complete (skipped)', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.chapters.get(CHAPTER)!.hidden_at = '2026-11-23T00:00:00Z';
    expect(await runOneImagePromptGeneration()).toMatchObject({ claimed: true, skipped: true });
    expect(state.queue.get(JOB)?.status).toBe('complete');
    expect(state.capturedPrompts).toEqual([]);
    expect(state.textRoles).toEqual([]);
    expect(state.keyUsers).toEqual([]);
    expect(state.rendered).toEqual([]);
    expect(state.images.size).toBe(0);
    expect(state.chapterWrites).toEqual([]);
    expect(state.chapters.get(CHAPTER)?.published_at).toBe('2026-08-13T00:00:00Z');
  });

  it('still processes a visible chapter (hidden_at null) as before', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.chapters.get(CHAPTER)!.hidden_at = null;
    expect(await runOneImagePromptGeneration()).toMatchObject({ claimed: true, promptCount: 1 });
    expect(state.queue.get(JOB)?.status).toBe('complete');
    expect(state.capturedPrompts).toHaveLength(1);
    expect(state.rendered).toHaveLength(1);
  });

  it('manual regeneration of a hidden chapter sends nothing out', async () => {
    const { regenerateChapterImages } = await import('./chapter-illustration');
    state.chapters.get(CHAPTER)!.hidden_at = '2026-11-23T00:00:00Z';
    await regenerateChapterImages(CHAPTER, 'owner-1');
    expect(state.capturedPrompts).toEqual([]);
    expect(state.rendered).toEqual([]);
    expect(state.images.size).toBe(0);
  });

  it('does not send the prompt to the image route when the chapter is hidden after prompt writing', async () => {
    const { generatePrompts } = await import('./image-prompts');
    const { queueChapterIllustration } = await import('./chapter-illustration');
    const prompts = (await generatePrompts(CHAPTER, STORY))!;
    expect(state.capturedPrompts).toHaveLength(1);
    state.chapters.get(CHAPTER)!.hidden_at = '2026-11-23T00:00:00Z';
    await queueChapterIllustration(CHAPTER, STORY, prompts);
    expect(state.rendered).toEqual([]);
    expect([...state.images.values()]).toEqual([expect.objectContaining({ status: 'failed', error: expect.stringMatching(/hidden/) })]);
  });
});


describe('image text per-attempt usage', () => {
  it('records the owner and summarizer usage on both billed malformed-output attempts', async () => {
    const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
    state.realTextGateway = true;
    state.story.model_config = { summarizer: 'custom/text-model' };
    await expect(runOneImagePromptGeneration()).rejects.toMatchObject({ role: 'summarizer', attempts: 2 });
    expect(state.usageEntries).toEqual([1, 2].map(() => ({
      payer: [STORY, 'owner-1'],
      entry: { role: 'summarizer', model: 'custom/text-model', promptTokens: 9, completionTokens: 2,
        costUsd: 0.02, succeeded: false, usedFallbackModel: false },
    })));
    expect(state.chapters.get(CHAPTER)?.image_prompts).toBeNull();
    expect(state.rendered).toEqual([]);
  });
});

it('regenerates through the real projected pipeline instead of sending or copying stored legacy prompts', async () => {
  const { regenerateChapterImages } = await import('./chapter-illustration');
  state.echoInput = true;
  state.chapters.get(CHAPTER)!.prose = '**GM note:** SYNTHETIC_SECRET\n\nA public scene.';
  state.chapters.get(CHAPTER)!.image_prompts = ['The masked visitor is secretly LEGACY_SECRET.'];
  await regenerateChapterImages(CHAPTER, 'owner-1');
  expect(state.capturedPrompts).toHaveLength(1);
  expect(state.rendered).toHaveLength(1);
  expect(state.images.size).toBe(1);
  const outputs = JSON.stringify([state.capturedPrompts, state.rendered, [...state.images.values()],
    state.chapters.get(CHAPTER)!.image_prompts]);
  expect(outputs).toContain('A public scene.');
  expect(outputs).not.toContain('SYNTHETIC_SECRET');
  expect(outputs).not.toContain('LEGACY_SECRET');
});


it('refuses image text dispatch with a missing API key', async () => {
  const { runOneImagePromptGeneration } = await import('@/lib/engine/image-prompts');
  state.apiKey = '';
  await expect(runOneImagePromptGeneration()).rejects.toThrow(/requires an API key/);
  expect(state.capturedPrompts).toEqual([]);
  expect(state.rendered).toEqual([]);
});


describe('fresh prompt proof issuance and single dispatch', () => {
  it('does not expose a way to certify legacy strings through the exported surface', async () => {
    const context = await import('./image-context');
    const promptsApi = await import('./image-prompts');
    const { queueChapterIllustration } = await import('./chapter-illustration');
    const legacy = ['LEGACY_UNMARKED_SECRET copied from an old stored prompt'];
    // Exercise the reviewer's exported mint if it ever reappears.
    const mint = (context as unknown as Record<string, unknown>).projectGeneratedImagePrompts;
    if (typeof mint === 'function') {
      const proof = mint(CHAPTER, 'story-1', legacy);
      await queueChapterIllustration(CHAPTER, 'story-1', proof);
      await queueChapterIllustration(CHAPTER, 'story-1', proof);
    }
    expect(context).not.toHaveProperty('projectGeneratedImagePrompts');
    expect(promptsApi).not.toHaveProperty('projectGeneratedImagePrompts');
    expect(Object.keys(promptsApi).sort()).toEqual(['IMAGE_PROMPT_SYSTEM_PROMPT', 'buildImagePromptUserPrompt',
      'consumeProjectedPromptProvenance', 'generatePrompts', 'imagePromptResultSchema', 'runOneImagePromptGeneration']);
    expect(promptsApi.consumeProjectedPromptProvenance(CHAPTER, 'story-1', legacy)).toBe(false);
    expect(state.rendered).toEqual([]);
    expect(state.images.size).toBe(0);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await expect(queueChapterIllustration(CHAPTER, 'story-1', legacy)).rejects.toThrow(/provenance/);
      await expect(queueChapterIllustration(CHAPTER, 'story-1', legacy)).rejects.toThrow(/provenance/);
      expect(warn).toHaveBeenCalledTimes(2);
      expect(state.rendered).toEqual([]);
      expect(state.images.size).toBe(0);
    } finally { warn.mockRestore(); }
  });

  it('issues proof only after fresh projected generation and consumes it on the first dispatch', async () => {
    const { generatePrompts } = await import('./image-prompts');
    const { queueChapterIllustration, generateChapterImage } = await import('./chapter-illustration');
    const legacy = ['LEGACY_UNMARKED_SECRET'];
    const prompts = await Reflect.apply(generatePrompts, undefined, [CHAPTER, 'story-1', legacy]);
    expect(state.capturedPrompts).toHaveLength(1);
    expect(Object.isFrozen(prompts)).toBe(true);
    expect(prompts).not.toEqual(legacy);
    await queueChapterIllustration(CHAPTER, 'story-1', prompts);
    expect(state.rendered).toHaveLength(1);
    expect(state.images.size).toBe(1);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await expect(queueChapterIllustration(CHAPTER, 'story-1', prompts)).rejects.toThrow(/provenance.*consumed/i);
      expect(warn).toHaveBeenCalledWith('chapter illustration refused', expect.objectContaining({
        chapterId: CHAPTER, storyId: 'story-1', reason: expect.stringMatching(/consumed/),
      }));
      expect(state.rendered).toHaveLength(1);
      expect(state.images.size).toBe(1);
      const imageId = [...state.images.keys()][0]!;
      const retry = await generateChapterImage(imageId);
      expect(retry.status).toBe('failed');
      expect(retry.error).toMatch(/provenance/);
      expect(state.rendered).toHaveLength(1);
      expect(state.capturedPrompts).toHaveLength(1);
    } finally { warn.mockRestore(); }
  });

  it('allows only one of two concurrent dispatches of a fresh batch', async () => {
    const { generatePrompts } = await import('./image-prompts');
    const { queueChapterIllustration } = await import('./chapter-illustration');
    const prompts = (await generatePrompts(CHAPTER, 'story-1'))!;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const attempts = await Promise.allSettled([queueChapterIllustration(CHAPTER, 'story-1', prompts),
        queueChapterIllustration(CHAPTER, 'story-1', prompts)]);
      expect(attempts.map((attempt) => attempt.status).sort()).toEqual(['fulfilled', 'rejected']);
      expect(state.rendered).toHaveLength(1);
      expect(state.images.size).toBe(1);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally { warn.mockRestore(); }
  });

  it('binds generated proof to its chapter/story and refuses copied arrays', async () => {
    const { generatePrompts } = await import('./image-prompts');
    const { queueChapterIllustration } = await import('./chapter-illustration');
    const prompts = (await generatePrompts(CHAPTER, 'story-1'))!;
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await expect(queueChapterIllustration('other-chapter', 'story-1', prompts)).rejects.toThrow(/provenance/);
      await expect(queueChapterIllustration(CHAPTER, 'other-story', prompts)).rejects.toThrow(/provenance/);
      await expect(queueChapterIllustration(CHAPTER, 'story-1', [...prompts])).rejects.toThrow(/provenance/);
      expect(state.rendered).toEqual([]);
      expect(state.images.size).toBe(0);
      await queueChapterIllustration(CHAPTER, 'story-1', prompts);
      expect(state.rendered).toHaveLength(1);
    } finally { warn.mockRestore(); }
  });

  it.each([[0, 3], [1, 3], [4, 6], [40, 6]])('asks for exactly the PC-based count (%i player characters -> %i prompts), in story order', async (pcs, wanted) => {
    const { generatePrompts } = await import('./image-prompts');
    state.playerCharacters = pcs;
    await generatePrompts(CHAPTER, 'story-1');
    expect(state.systemPrompts.at(-1)).toContain(`Produce exactly ${wanted} prompts`);
    expect(state.systemPrompts.at(-1)).toContain('earliest first');
  });
});

describe('image prompt system prompt style and naming rules', () => {
  it('tells the summarizer not to describe art style or medium', async () => {
    const { IMAGE_PROMPT_SYSTEM_PROMPT } = await import('@/lib/engine/image-prompts');
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/style|medium/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/do not (describe|mention|name)[^.]*(style|medium)/i);
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).not.toMatch(/manga-style illustrator/i);
  });

  it('tells the summarizer to name every depicted character exactly', async () => {
    const { IMAGE_PROMPT_SYSTEM_PROMPT } = await import('@/lib/engine/image-prompts');
    expect(IMAGE_PROMPT_SYSTEM_PROMPT).toMatch(/exact[^.]*name/i);
  });
});

it('passes selected public appearance from entity query to prompt writer', async () => {
  state.entities.set('entity-1', { id: 'entity-1', story_id: STORY, name: 'Ada', type: 'character', data: { appearance: 'Silver hair', notes: 'PRIVATE' } });
  const { generatePrompts } = await import('./image-prompts'); await generatePrompts(CHAPTER, STORY);
  expect(state.capturedPrompts[0]).toContain('Silver hair'); expect(state.capturedPrompts[0]).not.toContain('PRIVATE');
});
