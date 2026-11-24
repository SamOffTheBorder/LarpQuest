import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  row: { validation_rules: [], canon_documents: { source: 'SECRET' } } as unknown,
  error: null as { message: string } | null,
  serviceRpc: vi.fn(), sessionRpc: vi.fn(),
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({ rpc: state.serviceRpc }),
  createClient: async () => ({ rpc: state.sessionRpc }),
}));
import { loadPrivateUniverseForEngine, loadPrivateUniverseForViewer } from './private-universe';

beforeEach(() => {
  vi.clearAllMocks();
  state.row = { validation_rules: [], canon_documents: { source: 'SECRET' } };
  state.error = null;
  const response = () => ({ maybeSingle: async () => ({ data: state.row, error: state.error }) });
  state.serviceRpc.mockImplementation(response);
  state.sessionRpc.mockImplementation(response);
});

it('loads engine context in exactly one protected call with the expected pin', async () => {
  expect(await loadPrivateUniverseForEngine('u', 1, { storyId: 'story' })).toMatchObject({ canon_documents: { source: 'SECRET' } });
  expect(state.serviceRpc.mock.calls).toEqual([['load_private_universe_for_story', {
    p_story_id: 'story', p_universe_id: 'u', p_version: 1,
  }]]);
  expect(state.sessionRpc).not.toHaveBeenCalled();
});

it('loads schema-edit content in exactly one owner-authorized database call', async () => {
  expect(await loadPrivateUniverseForEngine('u', 2, { ownerId: 'owner' })).not.toBeNull();
  expect(state.serviceRpc.mock.calls).toEqual([['load_private_universe_for_owner', {
    p_owner_id: 'owner', p_universe_id: 'u', p_version: 2,
  }]]);
});

it('loads Rules in exactly one session call without a service preflight', async () => {
  expect(await loadPrivateUniverseForViewer('u', 1, 'story')).not.toBeNull();
  expect(state.sessionRpc.mock.calls).toEqual([['load_private_universe_for_viewer', {
    p_story_id: 'story', p_universe_id: 'u', p_version: 1,
  }]]);
  expect(state.serviceRpc).not.toHaveBeenCalled();
});

it('uses the protected fetch result after ownership or pin changes, with no JS ownership comparison', async () => {
  // A change committed before the RPC snapshot denies its protected SELECT.
  state.serviceRpc.mockImplementation(() => ({ maybeSingle: async () => ({ data: null, error: null }) }));
  expect(await loadPrivateUniverseForEngine('u', 1, { storyId: 'transferred-or-upgraded' })).toBeNull();
  expect(state.serviceRpc).toHaveBeenCalledTimes(1);
});

it('treats denied stories and absent private rows identically for every loader', async () => {
  state.row = null;
  expect(await loadPrivateUniverseForEngine('u', 1, { storyId: 'denied' })).toBeNull();
  expect(await loadPrivateUniverseForEngine('u', 1, { storyId: 'legacy' })).toBeNull();
  expect(await loadPrivateUniverseForEngine('u', 1, { ownerId: 'outsider' })).toBeNull();
  expect(await loadPrivateUniverseForViewer('u', 1, 'denied')).toBeNull();
  expect(state.serviceRpc).toHaveBeenCalledTimes(3);
  expect(state.sessionRpc).toHaveBeenCalledTimes(1);
});

it('propagates database read errors from every protected load', async () => {
  state.error = { message: 'unavailable' };
  await expect(loadPrivateUniverseForEngine('u', 1, { storyId: 'story' })).rejects.toThrow('unavailable');
  await expect(loadPrivateUniverseForEngine('u', 1, { ownerId: 'owner' })).rejects.toThrow('unavailable');
  await expect(loadPrivateUniverseForViewer('u', 1, 'story')).rejects.toThrow('unavailable');
});

it('validates private payloads at the database boundary', async () => {
  state.row = { validation_rules: 'invalid' };
  await expect(loadPrivateUniverseForEngine('u', 1, { storyId: 'story' })).rejects.toThrow();
});
