import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.OPENROUTER_API_KEY ??= 'platform-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const state = vi.hoisted(() => ({
  user: { id: 'signed-in-user' } as { id: string } | null,
  setCreatorEnabled: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    if (state.user === null) throw new Error('redirect: /sign-in');
    return state.user;
  },
}));

vi.mock('@/lib/engine/profiles', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/engine/profiles')>()),
  setCreatorEnabled: state.setCreatorEnabled,
}));

const { setCreatorEnabledAction } = await import('@/app/settings/creator/actions');
const { ProfileRequiredError } = await import('@/lib/engine/profiles');

function form(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

beforeEach(() => {
  state.user = { id: 'signed-in-user' };
  state.setCreatorEnabled.mockReset();
});

describe('setCreatorEnabledAction', () => {
  it('switches on for the signed-in user only, ignoring any id in the form', async () => {
    state.setCreatorEnabled.mockResolvedValue(true);
    const result = await setCreatorEnabledAction(form({ enabled: 'true' }));
    expect(state.setCreatorEnabled).toHaveBeenCalledWith('signed-in-user', true);
    expect(result).toEqual({ status: 'ok', enabled: true, message: 'Creator mode is on.' });

    state.setCreatorEnabled.mockClear();
    const withId = await setCreatorEnabledAction(form({ enabled: 'true', userId: 'someone-else' }));
    expect(withId.status).toBe('error');
    expect(state.setCreatorEnabled).not.toHaveBeenCalled();
  });

  it('switches off', async () => {
    state.setCreatorEnabled.mockResolvedValue(false);
    const result = await setCreatorEnabledAction(form({ enabled: 'false' }));
    expect(state.setCreatorEnabled).toHaveBeenCalledWith('signed-in-user', false);
    expect(result).toMatchObject({ status: 'ok', enabled: false });
  });

  it('refuses when signed out', async () => {
    state.user = null;
    await expect(setCreatorEnabledAction(form({ enabled: 'true' }))).rejects.toThrow('redirect');
    expect(state.setCreatorEnabled).not.toHaveBeenCalled();
  });

  it('rejects a malformed value before any service call', async () => {
    const result = await setCreatorEnabledAction(form({ enabled: 'maybe' }));
    expect(result.status).toBe('error');
    expect(state.setCreatorEnabled).not.toHaveBeenCalled();
  });

  it('maps a missing profile and unknown errors to fixed messages', async () => {
    state.setCreatorEnabled.mockRejectedValueOnce(new ProfileRequiredError());
    expect((await setCreatorEnabledAction(form({ enabled: 'true' }))).message).toContain('username');
    state.setCreatorEnabled.mockRejectedValueOnce(new Error('relation "profiles" does not exist'));
    const failed = await setCreatorEnabledAction(form({ enabled: 'true' }));
    expect(failed.message).not.toContain('relation');
    expect(failed.status).toBe('error');
  });
});
