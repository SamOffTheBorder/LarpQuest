import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  calls: [] as string[],
  resolved: { status: 'not_found' } as Record<string, unknown>,
  rateError: null as unknown,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/creator/links', () => ({
  resolveLinkToken: () => { state.calls.push('lookup'); return Promise.resolve(state.resolved); },
}));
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
    assertWithinRateLimit: () => { state.calls.push('limit'); return state.rateError ? Promise.reject(state.rateError) : Promise.resolve(); },
  };
});

import { BROWSER_COOKIE_NAME, audienceCookieName, newBrowserId, parseBrowserId } from '@/lib/creator/audience';
import { RateLimitExceededError } from '@/lib/rate-limit';

import { GET } from '@/app/viewers/[token]/route';

const STORY = '11111111-1111-4111-8111-111111111111';
const CREATOR = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'T'.repeat(43);
const SECRET = 'x'.repeat(40);
const OK = { status: 'ok', storyId: STORY, creatorId: CREATOR, tokenHash: 'a'.repeat(64) };

function call(cookie?: string, host = 'localhost:3000') {
  return GET(
    new Request(`http://${host}/viewers/${TOKEN}`, cookie ? { headers: { cookie } } : undefined),
    { params: Promise.resolve({ token: TOKEN }) },
  );
}

beforeEach(() => {
  state.resolved = OK;
  state.calls = [];
  state.rateError = null;
  process.env.CREATOR_SESSION_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.CREATOR_SESSION_SECRET;
});

function expectHeaders(res: Response) {
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('referrer-policy')).toBe('no-referrer');
}

describe('GET /viewers/[token]', () => {
  it('redirects 303 with both cookies and never puts the token in the redirect', async () => {
    const res = await call();
    expect(res.status).toBe(303);
    const location = res.headers.get('location') ?? '';
    expect(location).toBe(`http://localhost:3000/viewers?s=${STORY}&c=${CREATOR}`);
    expect(location).not.toContain(TOKEN);
    const cookies = res.headers.getSetCookie().join('\n');
    expect(cookies).toContain(`${BROWSER_COOKIE_NAME}=`);
    expect(cookies).toContain(`${audienceCookieName(STORY, CREATOR)}=v2.`);
    expect(cookies).not.toContain(TOKEN);
    expectHeaders(res);
  });

  it('keeps a valid existing browser cookie instead of replacing it', async () => {
    const id = newBrowserId();
    if (!id.ok) throw new Error('no id');
    const res = await call(`${BROWSER_COOKIE_NAME}=${id.value}`);
    const cookies = res.headers.getSetCookie();
    expect(cookies.some((c) => c.startsWith(`${BROWSER_COOKIE_NAME}=`))).toBe(false);
    expect(cookies.some((c) => c.startsWith(audienceCookieName(STORY, CREATOR)))).toBe(true);
  });

  it('answers every not-current token with the same plain 404 and no cookie', async () => {
    state.resolved = { status: 'not_found' };
    const res = await call();
    expect(res.status).toBe(404);
    expect(await res.text()).toBe('Not found');
    expect(res.headers.getSetCookie()).toEqual([]);
    expectHeaders(res);
  });

  it('carries Retry-After on 429 and sets no cookie', async () => {
    state.rateError = new RateLimitExceededError('viewer_join', 30);
    const res = await call();
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
    expect(res.headers.getSetCookie()).toEqual([]);
    expectHeaders(res);
  });

  it('is 503 with no cookie when the secret is missing or short', async () => {
    delete process.env.CREATOR_SESSION_SECRET;
    let res = await call();
    expect(res.status).toBe(503);
    expect(res.headers.getSetCookie()).toEqual([]);
    process.env.CREATOR_SESSION_SECRET = 'short';
    res = await call();
    expect(res.status).toBe(503);
    expect(res.headers.getSetCookie()).toEqual([]);
    expectHeaders(res);
  });

  it('is 503 when the link service is unavailable', async () => {
    state.resolved = { status: 'unavailable' };
    const res = await call();
    expect(res.status).toBe(503);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it('never leaks the token or an error message on an unexpected failure', async () => {
    state.rateError = new Error(`boom ${TOKEN}`);
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain(TOKEN);
    expectHeaders(res);
  });
});


describe('round 2 join protections', () => {
  it('limits join before token lookup, including a rejected join', async () => {
    await call();
    expect(state.calls).toEqual(['limit', 'lookup']);
    state.calls = [];
    state.rateError = new RateLimitExceededError('viewer_join', 30);
    await call();
    expect(state.calls).toEqual(['limit']);
  });

  it('replaces an invalid browser identity with a fresh valid identity', async () => {
    const res = await call(`${BROWSER_COOKIE_NAME}=invalid`);
    const browserCookie = res.headers.getSetCookie().find((c) => c.startsWith(`${BROWSER_COOKIE_NAME}=`));
    expect(browserCookie).toBeDefined();
    const value = browserCookie!.split(';')[0]!.slice(BROWSER_COOKIE_NAME.length + 1);
    expect(parseBrowserId(value)).toBe(value);
    expect(value).not.toBe('invalid');
  });

  it.each(['localhost:3000', 'public.example'])('sets both cookies with the required attributes on %s', async (host) => {
    const res = await call(undefined, host);
    const cookies = res.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    for (const cookie of cookies) {
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=lax');
      expect(cookie).toContain('Path=/;');
      expect(cookie).toContain('Max-Age=2592000');
      expect(cookie.includes('; Secure')).toBe(host !== 'localhost:3000');
    }
  });
});
