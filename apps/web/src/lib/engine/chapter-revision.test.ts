import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * reviseChapterWithNarrator: a successful narrator call replaces the chapter's
 * prose through editChapterProse (the same in-place edit path a manual edit
 * uses); a failed or empty call leaves the chapter untouched. The revision
 * never touches submissions, and the narrator model comes from the story's
 * model_config.
 */

const hoisted = vi.hoisted(() => ({
  narration: 'succeed' as 'succeed' | 'throw' | 'incomplete' | 'empty',
  capturedModelConfig: undefined as unknown,
  editCalls: [] as { chapterId: string; prose: string }[],
  submissionSelects: 0,
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/engine/membership', () => ({
  requireRole: vi.fn(async () => {}),
}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => ({ record: async () => {} }),
}));

vi.mock('@/lib/ai/spend', () => ({
  createBudgetGuard: () => ({ assertWithinBudget: async () => {} }),
}));

vi.mock('@/lib/memory/retrieval', () => ({
  retrieveRelevantSummaries: async () => [],
}));

vi.mock('@/lib/ai/gateway', () => ({
  streamNarration: async (_deps: unknown, args: { modelConfig: unknown }) => {
    hoisted.capturedModelConfig = args.modelConfig;
    if (hoisted.narration === 'throw') throw new Error('provider exploded');
    if (hoisted.narration === 'incomplete') {
      return { prose: 'half a', resolvedModel: 'm', usedFallbackModel: false, completed: false };
    }
    if (hoisted.narration === 'empty') {
      return { prose: '   ', resolvedModel: 'm', usedFallbackModel: false, completed: true };
    }
    return { prose: '  The revised chapter.  ', resolvedModel: 'm', usedFallbackModel: false, completed: true };
  },
}));

vi.mock('@/lib/engine/chapters', async () => {
  const actual = await vi.importActual<typeof import('@/lib/engine/chapters')>('@/lib/engine/chapters');
  return {
    ...actual,
    editChapterProse: vi.fn(async (chapterId: string, _u: string, _s: string, prose: string) => {
      hoisted.editCalls.push({ chapterId, prose });
      return { reversedCount: 1, conflictCount: 0, changed: true };
    }),
  };
});

vi.mock('@/lib/supabase/server', () => {
  const CHAPTER = {
    id: 'chapter-1',
    story_id: 'story-1',
    turn_number: 5,
    turn_mode: 'freeform',
    prose: 'The original chapter.',
    turn_id: null,
    archived_at: null,
  };
  const STORY = {
    title: 'Test Story',
    model_config: { narrator: 'test/model-x' },
    world_ledger: {},
    turn_config: {},
    content_rating: 'teen',
    conflict_policy: 'narrative_priority',
  };

  function from(table: string) {
    const builder: Record<string, unknown> = {
      _table: table,
      select() {
        if (table === 'submissions') hoisted.submissionSelects += 1;
        return builder;
      },
      eq() {
        return builder;
      },
      is() {
        return builder;
      },
      lt() {
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return Promise.resolve({ data: [], error: null });
      },
      async maybeSingle() {
        if (table === 'chapters') return { data: { ...CHAPTER }, error: null };
        return { data: null, error: null };
      },
      async single() {
        if (table === 'stories') return { data: { ...STORY }, error: null };
        return { data: null, error: null };
      },
      then(resolve: (r: { data: unknown[]; error: null }) => void) {
        resolve({ data: [], error: null });
      },
    };
    return builder;
  }

  return { createServiceRoleClient: () => ({ from }) };
});

const { reviseChapterWithNarrator, NarratorRevisionError } = await import('@/lib/engine/chapter-revision');
const { editChapterProse } = await import('@/lib/engine/chapters');

beforeEach(() => {
  hoisted.narration = 'succeed';
  hoisted.capturedModelConfig = undefined;
  hoisted.editCalls = [];
  hoisted.submissionSelects = 0;
  vi.mocked(editChapterProse).mockClear();
});

describe('reviseChapterWithNarrator', () => {
  it('replaces prose through editChapterProse on a successful revision', async () => {
    const result = await reviseChapterWithNarrator('chapter-1', 'owner-1', 'story-1', 'Make it darker.');

    expect(result).toEqual({ reversedCount: 1, conflictCount: 0, changed: true });
    expect(hoisted.editCalls).toEqual([{ chapterId: 'chapter-1', prose: 'The revised chapter.' }]);
  });

  it('resolves the narrator model from the story model_config, not a literal', async () => {
    await reviseChapterWithNarrator('chapter-1', 'owner-1', 'story-1', 'Tighten it.');
    expect(hoisted.capturedModelConfig).toEqual({ narrator: 'test/model-x' });
  });

  it('never reads or writes submissions', async () => {
    await reviseChapterWithNarrator('chapter-1', 'owner-1', 'story-1', 'Trim it.');
    expect(hoisted.submissionSelects).toBe(0);
  });

  it('leaves the chapter untouched when the narrator call throws', async () => {
    hoisted.narration = 'throw';
    await expect(
      reviseChapterWithNarrator('chapter-1', 'owner-1', 'story-1', 'Change the ending.'),
    ).rejects.toThrow(NarratorRevisionError);
    expect(editChapterProse).not.toHaveBeenCalled();
  });

  it('leaves the chapter untouched on an incomplete stream', async () => {
    hoisted.narration = 'incomplete';
    await expect(
      reviseChapterWithNarrator('chapter-1', 'owner-1', 'story-1', 'More detail.'),
    ).rejects.toThrow(NarratorRevisionError);
    expect(editChapterProse).not.toHaveBeenCalled();
  });

  it('leaves the chapter untouched on empty prose', async () => {
    hoisted.narration = 'empty';
    await expect(
      reviseChapterWithNarrator('chapter-1', 'owner-1', 'story-1', 'Shorten.'),
    ).rejects.toThrow(NarratorRevisionError);
    expect(editChapterProse).not.toHaveBeenCalled();
  });
});
