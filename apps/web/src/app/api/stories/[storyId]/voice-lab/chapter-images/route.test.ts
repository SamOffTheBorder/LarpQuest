import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ user: { id: 'u1' } as { id: string } | null, role: 'owner' as string }));
vi.mock('@/lib/auth', () => ({ requireUserForApi: async () => state.user }));
vi.mock('@/lib/engine/membership', () => ({
  requireRole: async (_s: string, _u: string, roles: string[]) => {
    if (!roles.includes(state.role)) throw new Error('forbidden');
  },
}));
vi.mock('@/app/stories/[storyId]/chapter-images-data', () => ({
  loadVoiceLabChapterImages: async () => ({ c1: { images: [], done: 0, total: 0, failed: 0 } }),
}));

import { GET } from './route';

const call = () => GET(new Request('http://x.test'), { params: Promise.resolve({ storyId: 's1' }) });

describe('GET voice-lab chapter-images', () => {
  beforeEach(() => {
    state.user = { id: 'u1' };
    state.role = 'owner';
  });
  it('401 without a user', async () => {
    state.user = null;
    expect((await call()).status).toBe(401);
  });
  it('404 for a player and leaks nothing', async () => {
    state.role = 'player';
    const res = await call();
    expect(res.status).toBe(404);
    expect(JSON.stringify(await res.json())).not.toContain('c1');
  });
  it.each(['owner', 'gm'])('200 no-store for %s', async (role) => {
    state.role = role;
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });
});
