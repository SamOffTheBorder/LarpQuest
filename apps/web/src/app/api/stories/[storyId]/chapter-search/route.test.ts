import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ user: true, failure: '', gm: false }));
vi.mock('@/lib/engine/membership', () => ({ holdsRole: async () => state.gm }));
vi.mock('@/lib/auth', () => ({ requireUserForApi: async () => state.user ? { id: 'session-user' } : null }));
vi.mock('@/lib/engine/search', () => {
  class SearchForbiddenError extends Error {}
  return { SearchForbiddenError, searchStory: vi.fn(async () => {
    if (state.failure === 'denied') throw new SearchForbiddenError();
    if (state.failure) throw new Error('private database details');
    return [
      { kind: 'chapter', id: 'c', turnNumber: 12, hitCount: 4, prose: 'must not ship', snippets: ['not needed'] },
      { kind: 'entity', id: 'e', turnNumber: null, hitCount: 0 },
    ];
  }) };
});
const { GET } = await import('./route');
const { searchStory } = await import('@/lib/engine/search');
const request = () => GET(new Request('http://localhost/api/stories/s/chapter-search?q=harbor'), { params: Promise.resolve({ storyId: 's' }) });
beforeEach(() => { state.user = true; state.failure = ''; state.gm = false; vi.clearAllMocks(); });

describe('chapter search endpoint', () => {
  it('returns metadata only and never caches private results', async () => {
    const response = await request();
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ results: [{ id: 'c', turnNumber: 12, hitCount: 4 }] });
    expect(searchStory).toHaveBeenCalledWith('s', 'harbor', { isGM: false });
  });
  it('tells the search whether the caller is an owner or GM', async () => {
    state.gm = true;
    await request();
    expect(searchStory).toHaveBeenCalledWith('s', 'harbor', { isGM: true });
  });
  it('rejects unauthenticated requests before search', async () => {
    state.user = false;
    expect((await request()).status).toBe(401);
    expect(searchStory).not.toHaveBeenCalled();
  });
  it('returns 403 for a nonmember and a separate generic error for database failure', async () => {
    state.failure = 'denied';
    expect((await request()).status).toBe(403);
    state.failure = 'db';
    const response = await request();
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain('private database');
  });
});
