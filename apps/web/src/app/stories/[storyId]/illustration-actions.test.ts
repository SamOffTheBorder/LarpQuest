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
  generating: false,
  setStyle: vi.fn(async (..._args: unknown[]) => {}),
}));

vi.mock('next/server', () => ({ after: (job: () => Promise<void>) => { state.afterJobs.push(job); } }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));
vi.mock('@/lib/engine/membership', () => ({
  requireRole: async () => { if (state.roleError) throw state.roleError; },
  InsufficientRoleError: class InsufficientRoleError extends Error {},
}));
vi.mock('@/lib/engine/chapter-illustration', () => ({
  isIllustrationEnabled: () => state.enabled,
  setIllustrationEnabled: async () => {},
  isChapterGenerating: async () => state.generating,
  setImageStyle: (...args: unknown[]) => state.setStyle(...args),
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

import { generateChapterImagesAction, setImageStyleAction } from './illustration-actions';

beforeEach(() => {
  state.roleError = null; state.hiddenAt = null; state.enabled = true; state.afterJobs = []; state.inserted = []; state.insertError = null; state.generating = false;
  state.setStyle.mockReset(); state.setStyle.mockResolvedValue(undefined);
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

  it('refuses a second batch while one is generating for the chapter', async () => {
    state.generating = true;
    const result = await generateChapterImagesAction('s1', 'c1');
    expect(result.status).toBe('error');
    expect(result.message).toMatch(/already generating/i);
    expect(state.afterJobs).toHaveLength(0);
    expect(state.regenerate).not.toHaveBeenCalled();
  });

  it('records no failed row when it loses a race with a batch that just started', async () => {
    state.regenerate.mockRejectedValue(Object.assign(new Error('busy'), { name: 'ChapterBusyError' }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await generateChapterImagesAction('s1', 'c1');
    await state.afterJobs[0]?.();
    expect(state.inserted).toEqual([]);
  });
});

describe('setImageStyleAction', () => {
  it('saves a style and reports it', async () => {
    const result = await setImageStyleAction('s1', 'Watercolor storybook');
    expect(result.status).toBe('ok');
    expect(state.setStyle).toHaveBeenCalledWith('s1', 'user-1', 'Watercolor storybook');
  });

  it('turns a validation failure into a plain message', async () => {
    const { z } = await import('zod');
    state.setStyle.mockImplementation(async () => { z.string().max(1).parse('too long'); });
    const result = await setImageStyleAction('s1', 'x');
    expect(result.status).toBe('error');
    expect(result.message).toMatch(/300/);
  });

  it('returns the permission error for a non-manager', async () => {
    state.setStyle.mockRejectedValue(new Error('You do not have permission to do that.'));
    const result = await setImageStyleAction('s1', 'x');
    expect(result).toEqual({ status: 'error', message: 'You do not have permission to do that.' });
  });

  it('hides the role error detail behind a fixed GM message', async () => {
    const { InsufficientRoleError } = await import('@/lib/engine/membership');
    state.setStyle.mockRejectedValue(new InsufficientRoleError('s1', 'u1', ['owner', 'gm']));
    const result = await setImageStyleAction('s1', 'x');
    expect(result).toEqual({ status: 'error', message: 'Only the GM can do that.' });
  });
});
