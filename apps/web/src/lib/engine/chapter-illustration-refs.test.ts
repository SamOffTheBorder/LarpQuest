import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Privacy: the character-reference loader must be given the prompt that went
 * through `projectImageRenderPrompt` at render time (GM notes stripped), never
 * the raw one. The projector is wrapped to add a marker, so one extra marker
 * proves the render step projected again.
 */

const state = vi.hoisted(() => ({
  loaderCalls: [] as { storyId: string; chapterId: string; prompt: string }[],
  renderPrompts: [] as string[],
  promptOutput: [] as string[],
  chapterImages: new Map<string, Record<string, unknown>>(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/ai/api-key', () => ({
  resolveUserApiKey: async () => ({ key: 'k', source: 'owner' }),
  resolvePlatformApiKey: () => ({ key: 'k', source: 'platform' }),
}));
vi.mock('@/lib/env', () => ({ serverEnv: () => ({ OPENROUTER_API_KEY: 'k' }), clientEnv: {} }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: () => ({ record: async () => {} }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: () => ({ assertWithinBudget: async () => {} }) }));
vi.mock('@/lib/ai/gateway', () => ({
  callStructured: async (_deps: unknown, args: { schema: { parse: (value: unknown) => unknown } }) => ({
    data: args.schema.parse({ prompts: state.promptOutput }), resolvedModel: 'text-model', usedFallbackModel: false,
  }),
}));
vi.mock('@/lib/engine/image-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/engine/image-context')>();
  return { ...actual, projectImageRenderPrompt: (prompt: string) => `${actual.projectImageRenderPrompt(prompt)}#` };
});
vi.mock('@/lib/engine/character-refs-loader', () => ({
  loadCharacterReferences: async (storyId: string, chapterId: string, prompt: string) => {
    state.loaderCalls.push({ storyId, chapterId, prompt });
    return [{ name: 'Mira', bytes: new Uint8Array([1]), contentType: 'image/png' }];
  },
}));
vi.mock('@/lib/ai/media-gateway', () => ({
  generateImage: async (_deps: unknown, args: { prompt: string }) => {
    state.renderPrompts.push(args.prompt);
    return { imageBytes: new Uint8Array([1, 2, 3]), contentType: 'image/png', resolvedModel: 'm', usedFallbackModel: false };
  },
}));
vi.mock('@/lib/supabase/server', () => {
  const stories = new Map<string, Record<string, unknown>>([['story-1', { id: 'story-1', owner_id: 'owner-1', turn_config: { media: { illustration: true } }, model_config: null }]]);
  const chapter = { id: 'chapter-1', story_id: 'story-1', prose: 'text', image_prompts: ['a scene'] };
  function from(table: string) {
    const filters: Record<string, unknown> = {};
    const builder = {
      select() { return builder; },
      eq(column: string, value: unknown) { filters[column] = value; return builder; },
      not() { return { then(resolve: (v: { data: unknown[]; error: null }) => void) { resolve({ data: [], error: null }); } }; },
      async maybeSingle() { return { data: table === 'story_members' ? { role: 'owner' } : null, error: null }; },
      async single() {
        if (table === 'stories') return { data: stories.get(filters.id as string) ?? null, error: null };
        if (table === 'chapters') return { data: chapter, error: null };
        if (table === 'chapter_images') {
          const row = state.chapterImages.get(filters.id as string);
          return row ? { data: { ...row, chapters: chapter }, error: null } : { data: null, error: { message: 'none' } };
        }
        return { data: null, error: null };
      },
      update(values: Record<string, unknown>) {
        return {
          eq(_c: string, value: unknown) {
            const existing = state.chapterImages.get(value as string);
            if (table === 'chapter_images' && existing) state.chapterImages.set(value as string, { ...existing, ...values });
            return {
              select() { return { async single() { return { data: null, error: null }; } }; },
              async then(resolve: (v: { error: null }) => void) { resolve({ error: null }); },
            };
          },
        };
      },
      insert(values: Record<string, unknown>) {
        return {
          select() {
            return {
              async single() {
                if (table !== 'chapter_images') return { data: null, error: null };
                const id = `image-${state.chapterImages.size + 1}`;
                state.chapterImages.set(id, { id, status: 'queued', storage_path: null, error: null, ...values });
                return { data: { id }, error: null };
              },
            };
          },
        };
      },
    };
    return builder;
  }
  return { createServiceRoleClient: () => ({ from, storage: { from: () => ({ async upload(path: string) { return { data: { path }, error: null }; } }) } }) };
});

const { queueChapterIllustration } = await import('@/lib/engine/chapter-illustration');

beforeEach(() => {
  state.loaderCalls.length = 0;
  state.renderPrompts.length = 0;
  state.chapterImages.clear();
});

describe('character references use the projected render prompt', () => {
  it('gives the loader the GM-stripped, re-projected prompt, not the raw one', async () => {
    state.promptOutput = ['Mira at the gate\n\n**GM note:** the gate hides a trap'];
    const { generatePrompts } = await import('./image-prompts');
    const batch = await generatePrompts('chapter-1', 'story-1');
    if (batch === null) throw new Error('Test requires illustration enabled.');

    await queueChapterIllustration('chapter-1', 'story-1', batch);

    expect(state.loaderCalls).toHaveLength(1);
    const { prompt } = state.loaderCalls[0]!;
    expect(prompt).not.toContain('trap');
    expect(prompt.endsWith('##')).toBe(true);
    expect(state.renderPrompts[0]).toContain(prompt);
  });
});
