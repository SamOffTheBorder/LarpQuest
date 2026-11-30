import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ row: null as { turn_config: unknown } | null, updated: null as unknown, requireRole: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/engine/membership', () => ({ requireRole: state.requireRole }));
vi.mock('@/lib/supabase/json', () => ({ toJson: (v: unknown) => v }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: state.row, error: null }) }) }),
      update: (value: unknown) => { state.updated = value; return { eq: async () => ({ error: null }) }; },
    }),
  }),
}));

import { getStoryDiceEnabled, setStoryDiceEnabled } from './dice-switch';

beforeEach(() => { state.row = { turn_config: {} }; state.updated = null; state.requireRole.mockReset().mockResolvedValue(undefined); });

describe('story dice switch', () => {
  it('defaults off for a missing story, missing config and invalid config', async () => {
    state.row = null; expect(await getStoryDiceEnabled('s')).toBe(false);
    state.row = { turn_config: null }; expect(await getStoryDiceEnabled('s')).toBe(false);
    state.row = { turn_config: { dice: { enabled: 'yes' } } }; expect(await getStoryDiceEnabled('s')).toBe(false);
    state.row = { turn_config: { dice: { enabled: true } } }; expect(await getStoryDiceEnabled('s')).toBe(true);
  });
  it('requires owner or gm and writes nothing when refused', async () => {
    state.requireRole.mockRejectedValue(new Error('forbidden'));
    await expect(setStoryDiceEnabled('s', 'u', true)).rejects.toThrow('forbidden');
    expect(state.requireRole).toHaveBeenCalledWith('s', 'u', ['owner', 'gm']);
    expect(state.updated).toBeNull();
  });
  it('rejects a non-boolean value', async () => {
    await expect(setStoryDiceEnabled('s', 'u', 'true' as unknown as boolean)).rejects.toThrow();
    expect(state.updated).toBeNull();
  });
  it('throws and writes nothing when turn_config or dice is not an object', async () => {
    for (const turn_config of [['a'], 'text', 5, { dice: 'x' }, { dice: ['y'] }]) {
      state.row = { turn_config }; state.updated = null;
      await expect(setStoryDiceEnabled('s', 'u', true)).rejects.toThrow();
      expect(state.updated).toBeNull();
    }
  });
  it('merges enabled without touching other turn_config or dice keys, on and off', async () => {
    state.row = { turn_config: { media: { illustration: true }, chapter_format: 'x', dice: { hiddenAudience: 'gm_only' } } };
    await setStoryDiceEnabled('s', 'u', true);
    expect(state.updated).toEqual({ turn_config: { media: { illustration: true }, chapter_format: 'x', dice: { hiddenAudience: 'gm_only', enabled: true } } });
    state.row = { turn_config: (state.updated as { turn_config: unknown }).turn_config };
    await setStoryDiceEnabled('s', 'u', false);
    expect(state.updated).toEqual({ turn_config: { media: { illustration: true }, chapter_format: 'x', dice: { hiddenAudience: 'gm_only', enabled: false } } });
  });
});
