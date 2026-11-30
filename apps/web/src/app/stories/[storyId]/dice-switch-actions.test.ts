import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => {
  class InsufficientRoleError extends Error {}
  return { InsufficientRoleError, set: vi.fn(), revalidate: vi.fn() };
});
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'session-user' }) }));
vi.mock('next/cache', () => ({ revalidatePath: state.revalidate }));
vi.mock('@/lib/engine/membership', () => ({ InsufficientRoleError: state.InsufficientRoleError }));
vi.mock('@/lib/engine/dice-switch', () => ({ setStoryDiceEnabled: state.set }));

import { setDiceEnabledAction } from './dice-switch-actions';

beforeEach(() => { vi.clearAllMocks(); state.set.mockResolvedValue(undefined); });

describe('setDiceEnabledAction', () => {
  it('saves as the session user and revalidates', async () => {
    expect(await setDiceEnabledAction('story', true)).toMatchObject({ status: 'ok' });
    expect(state.set).toHaveBeenCalledWith('story', 'session-user', true);
    expect(state.revalidate).toHaveBeenCalledWith('/stories/story/settings');
  });
  it('rejects a non-boolean without saving', async () => {
    expect((await setDiceEnabledAction('story', 'yes')).status).toBe('error');
    expect(state.set).not.toHaveBeenCalled();
  });
  it('reports an owner/GM-only refusal and masks other errors', async () => {
    state.set.mockRejectedValueOnce(new state.InsufficientRoleError());
    expect(await setDiceEnabledAction('story', false)).toEqual({ status: 'error', message: 'Only the owner or a GM can change dice.' });
    state.set.mockRejectedValueOnce(new Error('SECRET'));
    expect(JSON.stringify(await setDiceEnabledAction('story', false))).not.toContain('SECRET');
    expect(state.revalidate).not.toHaveBeenCalled();
  });
});
