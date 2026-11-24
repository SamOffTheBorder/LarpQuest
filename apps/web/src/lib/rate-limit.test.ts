import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The TS layer's only real logic: translate the RPC's {allowed, retry_after}
 * into either a return or a RateLimitExceededError, and fail open (rather
 * than blocking the caller) when the check itself cannot be answered.
 */

const state = vi.hoisted(() => ({
  response: { data: null as { allowed: boolean; current_count: number; retry_after_seconds: number } | null, error: null as { message: string } | null },
  lastArgs: null as Record<string, unknown> | null,
  handler: null as ((args: Record<string, unknown>) => unknown) | null,
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    rpc(fn: string, args: Record<string, unknown>) {
      state.lastArgs = args;
      return {
        single: async () => (state.handler !== null ? state.handler(args) : state.response),
      };
    },
  }),
}));

beforeEach(() => {
  state.response = { data: null, error: null };
  state.lastArgs = null;
  state.handler = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('assertWithinRateLimit', () => {
  it.each([
    ['dice_request', 60, 60],
    ['viewer_join', 20, 300], ['viewer_vote', 30, 60], ['viewer_vote_ip', 120, 60],
    ['creator_poll_start', 10, 3600], ['creator_link_create', 20, 3600],
    ['creator_public_read', 120, 60], ['creator_public_ip', 1200, 60],
  ] as const)('uses the %s budget and fails open on counter errors', async (action, limit, windowSeconds) => {
    const { assertWithinRateLimit } = await import('./rate-limit');
    state.response = { data: { allowed: true, current_count: 1, retry_after_seconds: 0 }, error: null };
    await assertWithinRateLimit(action, 'identity');
    expect(state.lastArgs).toMatchObject({ p_action: action, p_key: 'identity', p_limit: limit, p_window_seconds: windowSeconds });
    state.response = { data: null, error: { message: 'connection refused' } };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(assertWithinRateLimit(action, 'identity')).resolves.toBeUndefined();
  });
  it('declares failClosed explicitly on every policy, false for all of them', async () => {
    const { POLICIES } = await import('./rate-limit');
    for (const policy of Object.values(POLICIES)) {
      expect(policy.failClosed).toBe(false);
    }
  });

  it('raises the existing error on a counter error when a policy is failClosed', async () => {
    const { POLICIES, assertWithinRateLimit, RateLimitExceededError } = await import('./rate-limit');
    state.response = { data: null, error: { message: 'connection refused' } };
    POLICIES.viewer_vote.failClosed = true;
    try {
      await expect(assertWithinRateLimit('viewer_vote', 'identity')).rejects.toThrow(RateLimitExceededError);
    } finally {
      POLICIES.viewer_vote.failClosed = false;
    }
  });

  it('returns without throwing when allowed', async () => {
    state.response = { data: { allowed: true, current_count: 1, retry_after_seconds: 0 }, error: null };

    const { assertWithinRateLimit } = await import('./rate-limit');
    await expect(assertWithinRateLimit('sign_in', '1.2.3.4')).resolves.toBeUndefined();
  });

  it('passes the action-specific policy to the RPC', async () => {
    state.response = { data: { allowed: true, current_count: 1, retry_after_seconds: 0 }, error: null };

    const { assertWithinRateLimit } = await import('./rate-limit');
    await assertWithinRateLimit('turn_generate', 'user-1');

    expect(state.lastArgs).toMatchObject({ p_action: 'turn_generate', p_key: 'user-1' });
    expect(state.lastArgs?.p_limit).toBeGreaterThan(0);
    expect(state.lastArgs?.p_window_seconds).toBeGreaterThan(0);
  });

  it('throws RateLimitExceededError with the retry time when denied', async () => {
    state.response = { data: { allowed: false, current_count: 6, retry_after_seconds: 42 }, error: null };

    const { assertWithinRateLimit, RateLimitExceededError } = await import('./rate-limit');

    const error = await assertWithinRateLimit('sign_in', '1.2.3.4').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(RateLimitExceededError);
    expect((error as InstanceType<typeof RateLimitExceededError>).retryAfterSeconds).toBe(42);
  });

  it('has a policy for share_link_create', async () => {
    state.response = { data: { allowed: true, current_count: 1, retry_after_seconds: 0 }, error: null };

    const { assertWithinRateLimit } = await import('./rate-limit');
    await assertWithinRateLimit('share_link_create', 'user-1');

    expect(state.lastArgs).toMatchObject({ p_action: 'share_link_create', p_key: 'user-1' });
    expect(state.lastArgs?.p_limit).toBeGreaterThan(0);
    expect(state.lastArgs?.p_window_seconds).toBeGreaterThan(0);
  });

  it('fails open — does not throw — when the database check itself errors', async () => {
    state.response = { data: null, error: { message: 'connection refused' } };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const { assertWithinRateLimit } = await import('./rate-limit');
    await expect(assertWithinRateLimit('sign_in', '1.2.3.4')).resolves.toBeUndefined();
    expect(consoleError).toHaveBeenCalled();
  });

  it('hands the limiter the exact key it is given, unchanged', async () => {
    state.response = { data: { allowed: true, current_count: 1, retry_after_seconds: 0 }, error: null };
    const { assertWithinRateLimit } = await import('./rate-limit');
    await assertWithinRateLimit('viewer_vote', 'viewer:poll-9:tok_abc ');
    expect(state.lastArgs?.p_key).toBe('viewer:poll-9:tok_abc ');
    await assertWithinRateLimit('viewer_vote_ip', '2001:db8::1');
    expect(state.lastArgs?.p_key).toBe('2001:db8::1');
  });

  it('budgets an identity key on viewer_vote and an IP key on viewer_vote_ip independently', async () => {
    // Fixed-window counter keyed by (action, key), like check_rate_limit.
    const counts = new Map<string, number>();
    state.handler = (args) => {
      const id = `${args.p_action as string}|${args.p_key as string}`;
      const n = (counts.get(id) ?? 0) + 1;
      counts.set(id, n);
      const allowed = n <= (args.p_limit as number);
      return { data: { allowed, current_count: n, retry_after_seconds: allowed ? 0 : 7 }, error: null };
    };
    const { assertWithinRateLimit, RateLimitExceededError, POLICIES } = await import('./rate-limit');

    for (let i = 0; i < POLICIES.viewer_vote.limit; i += 1) await assertWithinRateLimit('viewer_vote', 'identity-1');
    await expect(assertWithinRateLimit('viewer_vote', 'identity-1')).rejects.toBeInstanceOf(RateLimitExceededError);

    // Exhausting the identity key does not refuse the IP key, another identity, or the same key elsewhere.
    await expect(assertWithinRateLimit('viewer_vote_ip', '203.0.113.5')).resolves.toBeUndefined();
    await expect(assertWithinRateLimit('viewer_vote', 'identity-2')).resolves.toBeUndefined();

    for (let i = 1; i < POLICIES.viewer_vote_ip.limit; i += 1) await assertWithinRateLimit('viewer_vote_ip', '203.0.113.5');
    await expect(assertWithinRateLimit('viewer_vote_ip', '203.0.113.5')).rejects.toBeInstanceOf(RateLimitExceededError);
    await expect(assertWithinRateLimit('viewer_vote_ip', '203.0.113.6')).resolves.toBeUndefined();
    await expect(assertWithinRateLimit('viewer_vote', 'identity-3')).resolves.toBeUndefined();
  });
});
