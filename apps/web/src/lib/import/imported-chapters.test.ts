import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  member: true,
  source: null as { content: string } | null,
  error: null as { message: string } | null,
  filters: {} as Record<string, unknown>,
}));

vi.mock('@/lib/engine/membership', () => ({
  assertMember: async () => { if (!state.member) throw new Error('Not a member'); },
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({ from: () => {
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { state.filters[key] = value; return query; },
      maybeSingle: async () => ({ data: state.source, error: state.error }),
    };
    return query;
  } }),
}));

import { getImportedChapterNumbers } from './imported-chapters';

beforeEach(() => {
  state.member = true;
  state.source = null;
  state.error = null;
  state.filters = {};
});

describe('imported chapter provenance', () => {
  it('attributes only chapter numbers preserved in the source transcript', async () => {
    state.source = { content: '# Chapter 1 — Start\nOld prose.\n# Chapter 4 — End\nMore prose.' };
    expect([...await getImportedChapterNumbers('story', 'user')]).toEqual([1, 4]);
    expect(state.filters).toEqual({ story_id: 'story', source_path: 'OGFile.md' });
  });

  it('does not infer import status without source provenance', async () => {
    expect([...await getImportedChapterNumbers('story', 'user')]).toEqual([]);
  });

  it('checks membership before reading source content and surfaces read failures', async () => {
    state.member = false;
    await expect(getImportedChapterNumbers('story', 'user')).rejects.toThrow('Not a member');
    expect(state.filters).toEqual({});
    state.member = true;
    state.error = { message: 'source unavailable' };
    await expect(getImportedChapterNumbers('story', 'user')).rejects.toThrow('source unavailable');
  });
});
