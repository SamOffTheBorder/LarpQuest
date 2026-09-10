import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  rpc: vi.fn(),
  requireRole: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/engine/membership', () => ({ requireRole: state.requireRole }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({ rpc: state.rpc }),
}));

const {
  addManualChapter,
  ManualChapterValidationError,
  MAX_MANUAL_CHAPTER_CHARACTERS,
} = await import('./manual-chapters');

beforeEach(() => {
  state.rpc.mockReset();
  state.requireRole.mockReset().mockResolvedValue(undefined);
});

describe('addManualChapter', () => {
  it('rejects blank prose before contacting the database', async () => {
    await expect(addManualChapter('story-1', 'user-1', ' \n\t ')).rejects.toBeInstanceOf(
      ManualChapterValidationError,
    );
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('rejects prose over the server-side size limit', async () => {
    await expect(
      addManualChapter('story-1', 'user-1', 'x'.repeat(MAX_MANUAL_CHAPTER_CHARACTERS + 1)),
    ).rejects.toThrow(/too large/);
    expect(state.rpc).not.toHaveBeenCalled();
  });

  it('requires GM authority and appends normalized prose through the RPC', async () => {
    state.rpc.mockResolvedValue({
      data: { id: 'chapter-7', turn_number: 7 },
      error: null,
    });

    await expect(addManualChapter('story-1', 'user-1', '  Imported chapter.  ')).resolves.toEqual({
      id: 'chapter-7',
      turnNumber: 7,
    });
    expect(state.requireRole).toHaveBeenCalledWith('story-1', 'user-1', ['owner', 'gm']);
    expect(state.rpc).toHaveBeenCalledWith('add_manual_chapter', {
      p_story_id: 'story-1',
      p_user_id: 'user-1',
      p_prose: 'Imported chapter.',
    });
  });
});
