import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const state = vi.hoisted(() => ({
  roleError: null as Error | null,
  hiddenAt: null as string | null,
  enabled: true,
  afterJobs: [] as (() => Promise<void>)[],
  regenerate: vi.fn(async (..._args: unknown[]) => {}),
  inserted: [] as unknown[],
  insertError: null as { message: string } | null,
}));

vi.mock('next/server', () => ({ after: (job: () => Promise<void>) => { state.afterJobs.push(job); } }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));
vi.mock('@/lib/engine/membership', () => ({
  requireRole: async () => { if (state.roleError) throw state.roleError; },
}));
vi.mock('@/lib/engine/chapter-illustration', () => ({
  isIllustrationEnabled: () => state.enabled,
  setIllustrationEnabled: async () => {},
  regenerateChapterImages: (...args: unknown[]) => state.regenerate(...args),
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      select: () => ({ eq: () => ({ single: async () => (table === 'chapters' ? { data: { story_id: 's1', hidden_at: state.hiddenAt }, error: null } : { data: { turn_config: {} }, error: null }) }) }),
      insert: async (row: unknown) => { state.inserted.push(row); return { error: state.insertError }; },
    }),
  }),
}));

import { generateChapterImagesAction } from './illustration-actions';

beforeEach(() => {
  state.roleError = null; state.hiddenAt = null; state.enabled = true; state.afterJobs = []; state.inserted = []; state.insertError = null;
  state.regenerate.mockReset(); state.regenerate.mockResolvedValue(undefined);
});

describe('generateChapterImagesAction', () => {
  it('refuses a user who is not owner or GM and queues nothing', async () => {
    state.roleError = new Error('You do not have permission to do that.');
    const result = await generateChapterImagesAction('s1', 'c1');
    expect(result.status).toBe('error');
    expect(state.afterJobs).toHaveLength(0);
    expect(state.regenerate).not.toHaveBeenCalled();
  });

  it('refuses a hidden chapter on the server and sends nothing out', async () => {
    state.hiddenAt = '2026-11-23T00:00:00Z';
    const result = await generateChapterImagesAction('s1', 'c1');
    expect(result.status).toBe('error');
    expect(result.message).toMatch(/hidden/i);
    expect(state.afterJobs).toHaveLength(0);
  });

  it('queues generation for an owner or GM', async () => {
    const result = await generateChapterImagesAction('s1', 'c1');
    expect(result.status).toBe('ok');
    await state.afterJobs[0]?.();
    expect(state.regenerate).toHaveBeenCalled();
  });

  it('records a failed prompt step as a visible failed image row', async () => {
    state.regenerate.mockRejectedValue(new Error('summarizer down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await generateChapterImagesAction('s1', 'c1');
    await state.afterJobs[0]?.();
    expect(state.inserted).toEqual([expect.objectContaining({ chapter_id: 'c1', story_id: 's1', status: 'failed', error: expect.stringContaining('summarizer down') })]);
  });

  it('reports a rejected failure-row insert instead of staying silent', async () => {
    state.regenerate.mockRejectedValue(new Error('summarizer down'));
    state.insertError = { message: 'rls denied' };
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await generateChapterImagesAction('s1', 'c1');
    await state.afterJobs[0]?.();
    expect(log).toHaveBeenCalledWith('could not record chapter image failure', expect.objectContaining({ chapterId: 'c1', message: 'rls denied' }));
  });
});
