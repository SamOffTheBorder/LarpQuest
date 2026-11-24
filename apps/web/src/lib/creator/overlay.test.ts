import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  calls: [] as unknown[][],
  resolved: { status: 'not_found' } as Record<string, unknown>,
  mayServe: true,
  snapshot: null as unknown,
  rateFail: false,
  mayCalls: [] as unknown[][],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/creator/links', () => ({
  resolveLinkToken: () => { state.calls.push(['lookup']); return Promise.resolve(state.resolved); },
  creatorMayServe: (...args: unknown[]) => {
    state.mayCalls.push(args);
    return Promise.resolve(state.mayServe);
  },
}));
vi.mock('@/lib/creator/polls', () => ({ readPollSnapshot: () => Promise.resolve(state.snapshot) }));
vi.mock('@/lib/request-ip', () => ({ callerIp: () => Promise.resolve('203.0.113.9') }));
vi.mock('@/lib/rate-limit', async () => {
  class RateLimitExceededError extends Error {
    constructor(
      readonly action: string,
      readonly retryAfterSeconds: number,
    ) {
      super('limited');
    }
  }
  return {
    RateLimitExceededError,
    assertWithinRateLimit: (action: string, key: string) => {
      state.calls.push([action, key]);
      return state.rateFail ? Promise.reject(new RateLimitExceededError(action, 5)) : Promise.resolve();
    },
  };
});

import { GET } from '@/app/api/creator/overlay/[token]/route';

const STORY = '11111111-1111-4111-8111-111111111111';
const CREATOR = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'O'.repeat(43);
const RAW = {
  id: '33333333-3333-4333-8333-333333333333',
  status: 'closed',
  title: 'Winner?',
  closes_at: 'x',
  server_time: 'y',
  options: [{ id: 'a', text: 'A' }],
  tallies: [{ optionId: 'a', count: 4 }],
};

function call() {
  return GET(new Request(`http://localhost:3000/api/creator/overlay/${TOKEN}`), {
    params: Promise.resolve({ token: TOKEN }),
  });
}

beforeEach(() => {
  delete process.env.CREATOR_SESSION_SECRET;
  state.resolved = { status: 'ok', storyId: STORY, creatorId: CREATOR, tokenHash: 'a'.repeat(64) };
  state.mayServe = true;
  state.snapshot = { outcome: 'ok', poll: RAW };
  state.rateFail = false;
  state.mayCalls = [];
  state.calls = [];
});

describe('overlay feed', () => {
  it('returns the public shape with no cookie, even with no session secret', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      poll: { title: 'Winner?', options: [{ id: 'a', text: 'A' }], tallies: [{ optionId: 'a', count: 4 }], status: 'closed' },
    });
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
    expect(state.mayCalls[0]).toEqual([STORY, CREATOR, 'overlay']);
  });

  it('is 403 for an unknown or revoked token', async () => {
    state.resolved = { status: 'not_found' };
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'denied' });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('is 403 when the overlay plugin is no longer allowed', async () => {
    state.mayServe = false;
    expect((await call()).status).toBe(403);
  });

  it('is poll null when there is nothing public', async () => {
    state.snapshot = { outcome: 'ok', poll: null };
    expect(await (await call()).json()).toEqual({ poll: null });
  });

  it('is 429 with Retry-After and 503 when links are unavailable', async () => {
    state.rateFail = true;
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('5');
    state.rateFail = false;
    state.resolved = { status: 'unavailable' };
    expect((await call()).status).toBe(503);
  });
});


it('limits overlay by IP then local token hash before resolving it', async () => {
  await call();
  expect(state.calls.slice(0, 3)).toEqual([
    ['creator_public_ip', '203.0.113.9'],
    ['creator_public_read', createHash('sha256').update(TOKEN).digest('hex')],
    ['lookup'],
  ]);
  state.calls = [];
  state.rateFail = true;
  expect((await call()).status).toBe(429);
  expect(state.calls).toEqual([['creator_public_ip', '203.0.113.9']]);
});
