import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  userId: 'user-1',
  role: null as string | null,
  updates: [] as unknown[],
  sessionStoryWrites: 0,
  updateError: false,
}));

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: state.userId }) }));
vi.mock('@/lib/engine/membership', () => ({
  isOwner: async () => state.role === 'owner',
}));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from() { state.sessionStoryWrites += 1; throw new Error('session client must not be used'); },
  }),
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      update: (values: unknown) => ({
        eq: async (col: string, id: string) => {
          state.updates.push({ table, values, col, id });
          return { error: state.updateError ? { message: 'boom' } : null };
        },
      }),
    }),
  }),
}));

const { saveStorySpendCapAction } = await import('@/lib/ai/spend-actions');

function form(cap: string, storyId = 'story-1') {
  const f = new FormData();
  f.set('cap', cap);
  f.set('storyId', storyId);
  return f;
}

beforeEach(() => {
  state.role = null;
  state.updates.length = 0;
  state.sessionStoryWrites = 0;
  state.updateError = false;
});

describe('saveStorySpendCapAction', () => {
  it('lets the owner set the cap through the service role', async () => {
    state.role = 'owner';
    const result = await saveStorySpendCapAction({ status: 'idle' }, form('25'));
    expect(result.status).toBe('saved');
    expect(state.updates).toEqual([{ table: 'stories', values: { spend_cap_usd: 25 }, col: 'id', id: 'story-1' }]);
    expect(state.sessionStoryWrites).toBe(0);
  });

  it.each(['gm', 'player', 'spectator', null])('refuses a %s (non-owner) and writes nothing', async (role) => {
    state.role = role;
    const result = await saveStorySpendCapAction({ status: 'idle' }, form('25'));
    expect(result.status).toBe('error');
    expect(state.updates).toEqual([]);
  });

  it('reports a failed write as an error', async () => {
    state.role = 'owner';
    state.updateError = true;
    expect((await saveStorySpendCapAction({ status: 'idle' }, form('25'))).status).toBe('error');
  });
});
