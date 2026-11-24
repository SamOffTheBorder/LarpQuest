import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Rule 3 on cast removal, as far as it is testable without a database: the
 * server action refuses non-owner/GM callers before any write, and the repo
 * seam reaches the `remove_voice_cast_member` RPC (the SQL function that
 * writes the compensating entity_history row) with the right arguments, and
 * never issues a delete against voice_cast or entity_history itself.
 *
 * NOT covered here until the migration is applied: that the RPC really writes
 * an entity_history row with is_reversal=true and `reverses` in the diff, that
 * the original rows stay, and RLS on voice_cast.
 */

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const state = vi.hoisted(() => ({
  rpcCalls: [] as { fn: string; args: Record<string, string> }[],
  fromCalls: [] as string[],
  rpcResult: { data: true as boolean | null, error: null as { message: string } | null },
  roleError: null as Error | null,
}));

vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));
vi.mock('@/lib/engine/membership', () => ({
  requireRole: async () => { if (state.roleError) throw state.roleError; },
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => { state.fromCalls.push(table); return {}; },
    rpc: async (fn: string, args: Record<string, string>) => { state.rpcCalls.push({ fn, args }); return state.rpcResult; },
  }),
}));

const { addToVoiceCastAction, removeFromVoiceCastAction } = await import('./cast-actions');

const ID = '00000000-0000-4000-8000-000000000001';
const ID2 = '00000000-0000-4000-8000-000000000002';

beforeEach(() => {
  state.rpcCalls = [];
  state.fromCalls = [];
  state.rpcResult = { data: true, error: null };
  state.roleError = null;
});

describe('removeFromVoiceCastAction', () => {
  it('calls the removal RPC once per character with story, entity and acting user', async () => {
    const result = await removeFromVoiceCastAction('story-1', [ID, ID2, ID]);
    expect(result).toEqual({ changed: [ID, ID2], unchanged: [] });
    expect(state.rpcCalls).toEqual([
      { fn: 'remove_voice_cast_member', args: { p_story_id: 'story-1', p_entity_id: ID, p_user_id: 'user-1' } },
      { fn: 'remove_voice_cast_member', args: { p_story_id: 'story-1', p_entity_id: ID2, p_user_id: 'user-1' } },
    ]);
  });

  it('never deletes rows directly: removal goes only through the RPC', async () => {
    await removeFromVoiceCastAction('story-1', [ID]);
    expect(state.fromCalls).toEqual([]);
    expect(state.rpcCalls.every((c) => c.fn === 'remove_voice_cast_member')).toBe(true);
  });

  it('reports a character that was not in the cast as unchanged', async () => {
    state.rpcResult = { data: false, error: null };
    expect(await removeFromVoiceCastAction('story-1', [ID])).toEqual({ changed: [], unchanged: [ID] });
  });

  it('refuses a non-owner/GM before any write', async () => {
    state.roleError = new Error('forbidden');
    await expect(removeFromVoiceCastAction('story-1', [ID])).rejects.toThrow('forbidden');
    expect(state.rpcCalls).toEqual([]);
  });

  it('surfaces an RPC failure instead of reporting success', async () => {
    state.rpcResult = { data: null, error: { message: 'boom' } };
    await expect(removeFromVoiceCastAction('story-1', [ID])).rejects.toThrow('Failed to remove from voice cast');
  });

  it('rejects non-uuid ids and empty lists before any write', async () => {
    await expect(removeFromVoiceCastAction('story-1', ['nope'])).rejects.toThrow();
    await expect(removeFromVoiceCastAction('story-1', [])).rejects.toThrow();
    expect(state.rpcCalls).toEqual([]);
  });
});

describe('addToVoiceCastAction', () => {
  it('refuses a non-owner/GM before any write', async () => {
    state.roleError = new Error('forbidden');
    await expect(addToVoiceCastAction('story-1', [ID])).rejects.toThrow('forbidden');
    expect(state.rpcCalls).toEqual([]);
  });
});
