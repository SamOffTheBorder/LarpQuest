import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  chapter: {} as Record<string, unknown>,
  entities: [] as { name: string; aliases: string[] | null }[],
  queue: new Map<string, Record<string, unknown>>(),
  chapterWrites: [] as Record<string, unknown>[],
  created: [] as { storyId: string; userId: string; input: Record<string, unknown> }[],
  tagBehavior: 'ok' as 'ok' | 'invalid',
  tagCalls: 0,
  tagResponse: [] as { line_index: number; speaker: string }[],
  createFails: false as false | 'rpc' | 'schema',
  ownerId: 'owner-1' as string | null,
  lastPrompt: '',
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key', WORKER_SECRET: 'test-secret' }),
  clientEnv: {},
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => ({ record: async () => {} }),
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: () => ({}),
}));

vi.mock('@/lib/ai/gateway', async () => {
  const actual = await vi.importActual<typeof import('@/lib/ai/gateway')>('@/lib/ai/gateway');

  return {
    ...actual,
    callStructured: async (_deps: unknown, args: { role: string; userPrompt: string }) => {
      state.tagCalls += 1;
      state.lastPrompt = args.userPrompt;
      expect(args.role).toBe('extractor');

      if (state.tagBehavior === 'invalid') {
        throw new actual.StructuredOutputError('extractor', 2, 'garbage', new Error('bad'));
      }

      return {
        data: { tags: state.tagResponse },
        resolvedModel: 'm',
        usedFallbackModel: false,
      };
    },
  };
});

vi.mock('@/lib/engine/entities', () => {
  class SchemaValidationError extends Error {}

  return {
  SchemaValidationError,
  createEntity: async (storyId: string, userId: string, input: Record<string, unknown>) => {
    if (state.createFails === 'schema') {
      throw new SchemaValidationError('type not allowed');
    }
    if (state.createFails) {
      throw new Error('rpc exploded');
    }
    state.created.push({ storyId, userId, input });
    return { id: `new-${state.created.length}`, ...input };
  },
  };
});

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
      async single() {
        if (table === 'chapters') {
          return { data: state.chapter, error: null };
        }
        if (table === 'stories') {
          return { data: { model_config: null, owner_id: state.ownerId }, error: null };
        }
        return { data: null, error: null };
      },
      update(values: Record<string, unknown>) {
        const updateBuilder = {
          eq(column: string, value: unknown) {
            filters[column] = value;
            return updateBuilder;
          },
          then(resolve: (v: { error: null }) => void) {
            if (table === 'chapters') {
              state.chapterWrites.push(values);
              state.chapter = { ...state.chapter, ...values };
            } else if (table === 'extraction_queue') {
              const id = filters.id as string;
              const row = state.queue.get(id);
              if (filters.status === undefined || row?.status === filters.status) {
                state.queue.set(id, { ...row, ...values });
              }
            }
            resolve({ error: null });
          },
        };
        return updateBuilder;
      },
      then(resolve: (v: { data: unknown[]; error: null }) => void) {
        resolve({ data: table === 'entities' ? state.entities : [], error: null });
      },
    };
    return builder;
  }

  return { createServiceRoleClient: () => ({ from }), createClient: async () => ({}) };
});

import { buildStoredSpeakerTags } from '@/lib/engine/speaker-tags';

const PROSE = ['"Run," said Kestrel.', '', '"Never," Vesper answered.'].join('\n');

beforeEach(() => {
  state.chapter = {
    prose: PROSE,
    speaker_tags: null,
    published_at: '2026-11-27T00:00:00Z',
  };
  state.entities = [{ name: 'Kestrel', aliases: ['The Hawk'] }];
  state.queue.clear();
  state.queue.set('job-1', { id: 'job-1', status: 'complete' });
  state.chapterWrites.length = 0;
  state.created.length = 0;
  state.tagBehavior = 'ok';
  state.tagCalls = 0;
  state.createFails = false;
  state.ownerId = 'owner-1';
  state.lastPrompt = '';
  state.tagResponse = [
    { line_index: 0, speaker: 'Kestrel' },
    { line_index: 2, speaker: 'Vesper' },
  ];
});

describe('speaker NPC extraction', () => {
  it('creates an NPC through createEntity for a new named speaker (controlledBy null)', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    const result = await processChapterSpeakers('chapter-1', 'story-1');

    expect(result.created).toEqual(['Vesper']);
    expect(state.created).toHaveLength(1);
    expect(state.created[0]).toMatchObject({
      storyId: 'story-1',
      userId: 'owner-1',
      input: { name: 'Vesper', controlledBy: null },
    });
  });

  it('creates nothing when the speaker matches an entity name or alias, ignoring case', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.tagResponse = [
      { line_index: 0, speaker: 'kestrel' },
      { line_index: 2, speaker: 'the hawk' },
    ];

    const result = await processChapterSpeakers('chapter-1', 'story-1');

    expect(result.created).toEqual([]);
    expect(state.created).toHaveLength(0);
  });

  it('skips placeholder speakers and creates each new name once', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.tagResponse = [
      { line_index: 0, speaker: 'Narrator' },
      { line_index: 2, speaker: 'Vesper' },
      { line_index: 0, speaker: 'vesper' },
    ];

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.created.map((c) => c.input.name)).toEqual(['Vesper']);
  });

  it('stores valid tags on the chapter and never touches publication fields', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.chapterWrites).toHaveLength(1);
    expect(state.chapterWrites[0]).toEqual({
      speaker_tags: buildStoredSpeakerTags(PROSE, [
        { line_index: 0, speaker: 'Kestrel' },
        { line_index: 2, speaker: 'Vesper' },
      ]),
    });
    expect(state.chapter.published_at).toBe('2026-11-27T00:00:00Z');
    expect(state.chapter.prose).toBe(PROSE);
  });

  it('reuses stored tags on a retry instead of calling the model again', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.chapter.speaker_tags = buildStoredSpeakerTags(PROSE, [
      { line_index: 2, speaker: 'Vesper' },
    ]);

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.tagCalls).toBe(0);
    expect(state.created.map((c) => c.input.name)).toEqual(['Vesper']);
  });

  it('reuses legacy tags stored without a hash', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.chapter.speaker_tags = [{ line_index: 2, speaker: 'Vesper' }];

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.tagCalls).toBe(0);
  });

  it('clears and regenerates tags stored for different prose (after a prose edit)', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.chapter.speaker_tags = buildStoredSpeakerTags('the old prose', [
      { line_index: 0, speaker: 'Ghost' },
    ]);

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.tagCalls).toBe(1);
    expect(state.chapterWrites[0]).toEqual({ speaker_tags: null });
    expect(state.chapterWrites).toHaveLength(2);
    expect(state.created.map((c) => c.input.name)).toEqual(['Vesper']);
  });

  it('lists aliases in the prompt and does not tag lines it never sent', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.tagResponse = [
      { line_index: 1, speaker: 'BlankLine' },
      { line_index: 2, speaker: 'Vesper' },
    ];

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.lastPrompt).toContain('Kestrel (also called: The Hawk)');
    expect(state.created.map((c) => c.input.name)).toEqual(['Vesper']);
  });

  it('matches a unique first name to an existing entity instead of creating a duplicate', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');

    state.entities = [{ name: 'Kestrel Vane', aliases: null }];
    state.tagResponse = [{ line_index: 0, speaker: 'Kestrel' }];

    await processChapterSpeakers('chapter-1', 'story-1');

    expect(state.created).toHaveLength(0);
  });

  it('does not match a first name shared by two entities', async () => {
    const { findUnknownSpeakers } = await import('@/lib/engine/speaker-extraction');

    expect(
      findUnknownSpeakers(
        [{ line_index: 0, speaker: 'Kestrel' }],
        [
          { name: 'Kestrel Vane', aliases: null },
          { name: 'Kestrel Moss', aliases: null },
        ],
      ),
    ).toEqual(['Kestrel']);
  });

  it('raises the typed SpeakerTagError when tag output is invalid after the gateway retry', async () => {
    const { processChapterSpeakers } = await import('@/lib/engine/speaker-extraction');
    const { SpeakerTagError } = await import('@/lib/engine/speaker-tags');

    state.tagBehavior = 'invalid';

    await expect(processChapterSpeakers('chapter-1', 'story-1')).rejects.toBeInstanceOf(
      SpeakerTagError,
    );
    expect(state.chapter.speaker_tags).toBeNull();
    expect(state.chapter.published_at).toBe('2026-11-27T00:00:00Z');
  });
});

describe('runSpeakerStep never blocks publication', () => {
  const job = { id: 'job-1', chapter_id: 'chapter-1', story_id: 'story-1', attempt_count: 1 };

  it('keeps the chapter published and queues a retry when NPC creation throws', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');

    state.createFails = 'rpc';

    await expect(runSpeakerStep(job)).resolves.toBeUndefined();

    expect(state.queue.get('job-1')?.status).toBe('queued');
    expect(String(state.queue.get('job-1')?.last_error)).toContain('rpc exploded');
    expect(state.chapter.published_at).toBe('2026-11-27T00:00:00Z');
    expect(state.chapter.prose).toBe(PROSE);
  });

  it('publishes with null tags and queues a retry when tagging fails', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');

    state.tagBehavior = 'invalid';

    await expect(runSpeakerStep(job)).resolves.toBeUndefined();

    expect(state.chapter.speaker_tags).toBeNull();
    expect(state.chapter.published_at).toBe('2026-11-27T00:00:00Z');
    expect(state.queue.get('job-1')?.status).toBe('queued');
  });

  it('on the last attempt records last_error and leaves the complete status alone', async () => {
    const { runSpeakerStep, MAX_SPEAKER_ATTEMPTS } = await import(
      '@/lib/engine/speaker-extraction'
    );

    state.createFails = 'rpc';

    await runSpeakerStep({ ...job, attempt_count: MAX_SPEAKER_ATTEMPTS });

    expect(state.queue.get('job-1')?.status).toBe('complete');
    expect(String(state.queue.get('job-1')?.last_error)).toContain('rpc exploded');
  });

  it('does not retry a schema-validation failure (permanent)', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');

    state.createFails = 'schema';

    await runSpeakerStep(job);

    expect(state.queue.get('job-1')?.status).toBe('complete');
    expect(String(state.queue.get('job-1')?.last_error)).toContain('permanent');
  });

  it('does not retry when the story has no owner (permanent)', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');

    state.ownerId = null;

    await runSpeakerStep(job);

    expect(state.queue.get('job-1')?.status).toBe('complete');
    expect(String(state.queue.get('job-1')?.last_error)).toContain('permanent');
    expect(state.created).toHaveLength(0);
  });

  it('does not un-claim a row another worker re-claimed after a prose edit', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');

    state.queue.set('job-1', { id: 'job-1', status: 'claimed' });
    state.createFails = 'rpc';

    await runSpeakerStep(job);

    expect(state.queue.get('job-1')?.status).toBe('claimed');
    expect(state.queue.get('job-1')?.last_error).toBeUndefined();
  });

  it('numbers CRLF prose lines by the same split the hash covers', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');
    const crlf = PROSE.replace(/\n/g, '\r\n');

    state.chapter = { ...state.chapter, prose: crlf };
    state.tagResponse = [{ line_index: 0, speaker: 'Kestrel' }];

    await runSpeakerStep(job);

    expect(state.chapter.speaker_tags).toEqual(
      buildStoredSpeakerTags(crlf, [{ line_index: 0, speaker: 'Kestrel' }]),
    );
  });

  it('leaves the queue row alone on success', async () => {
    const { runSpeakerStep } = await import('@/lib/engine/speaker-extraction');

    await runSpeakerStep(job);

    expect(state.queue.get('job-1')?.status).toBe('complete');
    expect(state.created).toHaveLength(1);
  });
});
