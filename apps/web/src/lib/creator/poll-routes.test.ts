import { isSameOrigin } from '@/lib/creator/public-http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  dbCalls: 0,
  linkHash: 'a'.repeat(64) as string | null,
  mayServe: true,
  snapshot: null as unknown,
  snapshotCalls: [] as unknown[][],
  castResult: { outcome: 'success', poll: null } as { outcome: string; poll: unknown },
  castCalls: [] as unknown[][],
  user: null as { id: string } | null,
  rateCalls: [] as unknown[][],
  rateFail: null as string | null,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/creator/links', () => ({
  currentViewerLinkHash: () => { state.dbCalls++; return Promise.resolve(state.linkHash); },
  creatorMayServe: () => Promise.resolve(state.mayServe),
}));
vi.mock('@/lib/creator/polls', () => ({
  readPollSnapshot: (...args: unknown[]) => {
    state.snapshotCalls.push(args);
    return Promise.resolve(state.snapshot);
  },
  castVote: (...args: unknown[]) => {
    state.castCalls.push(args);
    return Promise.resolve(state.castResult);
  },
}));
vi.mock('@/lib/auth', () => ({ getUser: () => Promise.resolve(state.user) }));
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
      state.rateCalls.push([action, key]);
      return state.rateFail === action
        ? Promise.reject(new RateLimitExceededError(action, 12))
        : Promise.resolve();
    },
  };
});

import {
  BROWSER_COOKIE_NAME,
  audienceCookieName,
  newBrowserId,
  signAudienceCookie,
} from '@/lib/creator/audience';

import { GET as snapshotGET } from '@/app/api/creator/polls/[pollId]/route';
import { POST as votePOST } from '@/app/api/creator/polls/[pollId]/vote/route';

const STORY = '11111111-1111-4111-8111-111111111111';
const CREATOR = '22222222-2222-4222-8222-222222222222';
const POLL = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const SECRET = 'x'.repeat(40);
const ORIGIN = 'http://localhost:3000';
const RAW_POLL = {
  id: POLL,
  status: 'open',
  title: 'Which way?',
  require_sign_in: true,
  closes_at: '2026-12-01T00:00:00Z',
  server_time: '2026-11-22T00:00:00Z',
  creator_id: CREATOR,
  options: [
    { id: 'a', text: 'Left', secret: 'x' },
    { id: 'b', text: 'Right' },
  ],
  tallies: [
    { optionId: 'a', count: 2 },
    { optionId: 'b', count: 1 },
  ],
};

let browserId = '';
function cookies(over: { hash?: string; omitBrowser?: boolean; omitAudience?: boolean } = {}) {
  const signed = signAudienceCookie(
    { storyId: STORY, creatorId: CREATOR, viewerTokenHash: over.hash ?? 'a'.repeat(64), browserId },
    Date.now(),
  );
  if (!signed.ok) throw new Error('sign');
  const parts: string[] = [];
  if (!over.omitBrowser) parts.push(`${BROWSER_COOKIE_NAME}=${browserId}`);
  if (!over.omitAudience) parts.push(`${audienceCookieName(STORY, CREATOR)}=${signed.value}`);
  return parts.join('; ');
}

function get(pollId = 'current', cookie = cookies()) {
  return snapshotGET(
    new Request(`${ORIGIN}/api/creator/polls/${pollId}?s=${STORY}&c=${CREATOR}`, { headers: { cookie } }),
    { params: Promise.resolve({ pollId }) },
  );
}
function vote(body: string, opts: { origin?: string | null; cookie?: string; pollId?: string } = {}) {
  const headers: Record<string, string> = { host: 'localhost:3000', cookie: opts.cookie ?? cookies(), 'content-type': 'application/json' };
  const origin = opts.origin === undefined ? ORIGIN : opts.origin;
  if (origin !== null) headers.origin = origin;
  const pollId = opts.pollId ?? 'current';
  return votePOST(
    new Request(`${ORIGIN}/api/creator/polls/${pollId}/vote?s=${STORY}&c=${CREATOR}`, {
      method: 'POST',
      headers,
      body,
    }),
    { params: Promise.resolve({ pollId }) },
  );
}
function expectHeaders(res: Response) {
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.get('referrer-policy')).toBe('no-referrer');
}

beforeEach(() => {
  process.env.CREATOR_SESSION_SECRET = SECRET;
  const id = newBrowserId();
  if (!id.ok) throw new Error('id');
  browserId = id.value;
  state.linkHash = 'a'.repeat(64);
  state.mayServe = true;
  state.snapshot = { outcome: 'ok', poll: RAW_POLL };
  state.snapshotCalls = [];
  state.castResult = { outcome: 'success', poll: { title: 't', options: [], tallies: [], status: 'open' } };
  state.castCalls = [];
  state.user = null;
  state.rateCalls = [];
  state.dbCalls = 0;
  state.rateFail = null;
  process.env.CREATOR_SESSION_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.CREATOR_SESSION_SECRET;
});

describe('snapshot route', () => {
  it('returns only the public four-key view', async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Object.keys(body)).toEqual(['poll']);
    expect(Object.keys(body.poll).sort()).toEqual(['options', 'status', 'tallies', 'title']);
    expect(body.poll.options[0]).toEqual({ id: 'a', text: 'Left' });
    expect(JSON.stringify(body)).not.toMatch(/closes_at|server_time|require_sign_in|creator_id|secret/);
    expectHeaders(res);
    expect(state.rateCalls).toEqual([['creator_public_ip', '203.0.113.9'], ['creator_public_read', `${STORY}:${CREATOR}:${browserId}`]]);
  });

  it('passes a real poll id through and treats other values as the current poll', async () => {
    await get(POLL);
    await get('current');
    expect(state.snapshotCalls[0]).toEqual([STORY, CREATOR, POLL]);
    expect(state.snapshotCalls[1]).toEqual([STORY, CREATOR, undefined]);
  });

  it('is 403 and empty without cookies, with a wrong cookie, or after the link rotated', async () => {
    for (const cookie of [
      cookies({ omitBrowser: true }),
      cookies({ omitAudience: true }),
      cookies({ hash: 'b'.repeat(64) }),
    ]) {
      const res = await get('current', cookie);
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'denied' });
      expectHeaders(res);
    }
    state.linkHash = null;
    expect((await get()).status).toBe(403);
    expect(state.snapshotCalls).toEqual([]);
  });

  it('re-checks creator access and denies when it is gone', async () => {
    state.mayServe = false;
    expect((await get()).status).toBe(403);
    expect(state.snapshotCalls).toEqual([]);
  });

  it('is 429 with Retry-After when rate limited', async () => {
    state.rateFail = 'creator_public_read';
    const res = await get();
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('12');
    expectHeaders(res);
  });

  it('is 503 without the secret', async () => {
    const cookie = cookies();
    delete process.env.CREATOR_SESSION_SECRET;
    const res = await get('current', cookie);
    expect(res.status).toBe(503);
    expectHeaders(res);
  });

  it('returns poll null when there is no public poll', async () => {
    state.snapshot = { outcome: 'ok', poll: null };
    expect(await (await get()).json()).toEqual({ poll: null });
    state.snapshot = null;
    expect(await (await get()).json()).toEqual({ poll: null });
  });
});

describe('vote route', () => {
  it('refuses a missing or different Origin before anything else', async () => {
    for (const origin of [null, 'https://evil.example']) {
      const res = await vote('{"optionId":"a"}', { origin });
      expect(res.status).toBe(403);
      expectHeaders(res);
    }
    expect(state.castCalls).toEqual([]);
    expect(state.rateCalls).toEqual([]);
  });

  it('is 403 when the audience cookie does not verify', async () => {
    const res = await vote('{"optionId":"a"}', { cookie: cookies({ omitAudience: true }) });
    expect(res.status).toBe(403);
    expect(state.castCalls).toEqual([]);
  });

  it('requires a strict body with exactly one option id and a small size', async () => {
    for (const body of [
      'not json',
      '{}',
      '{"optionId":""}',
      '{"optionId":1}',
      '{"optionId":"a","userId":"x"}',
      '{"optionId":"a","pollId":"x"}',
      JSON.stringify({ optionId: 'a'.repeat(300) }),
    ]) {
      const res = await vote(body);
      expect(res.status).toBe(400);
      expectHeaders(res);
    }
    expect(state.castCalls).toEqual([]);
  });

  it('resolves current to the open poll id and takes ids from the cookie and session only', async () => {
    state.user = { id: USER };
    const res = await vote('{"optionId":"a"}');
    expect(res.status).toBe(200);
    expect(state.castCalls).toEqual([[POLL, STORY, CREATOR, { browserId, userId: USER }, 'a']]);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['outcome', 'poll']);
    expectHeaders(res);
  });

  it('sends a null user id for an anonymous voter and applies both vote limits', async () => {
    await vote('{"optionId":"b"}');
    expect((state.castCalls[0]?.[3] as { userId: unknown }).userId).toBeNull();
    expect(state.rateCalls.map((c) => c[0])).toEqual(['creator_public_ip', 'viewer_vote_ip', 'viewer_vote']);
    expect(state.rateCalls[2]?.[1]).toMatch(/^[0-9a-f]{64}$/);
    expect(state.rateCalls[1]?.[1]).toBe('203.0.113.9');
  });

  it('is 404 refused_poll when no poll is open', async () => {
    state.snapshot = { outcome: 'ok', poll: { ...RAW_POLL, status: 'closed' } };
    const res = await vote('{"optionId":"a"}');
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ outcome: 'refused_poll', poll: null });
    expect(state.castCalls).toEqual([]);
  });

  it('maps outcomes to statuses, including sign_in_required and unconfirmed', async () => {
    const cases: [string, number][] = [
      ['success', 200],
      ['repeat', 200],
      ['unconfirmed', 200],
      ['sign_in_required', 401],
      ['conflict', 409],
      ['closed', 409],
      ['refused_poll', 404],
      ['invalid_option', 400],
    ];
    for (const [outcome, status] of cases) {
      state.castResult = { outcome, poll: null };
      const res = await vote('{"optionId":"a"}');
      expect(res.status).toBe(status);
      expect((await res.json()).outcome).toBe(outcome);
    }
  });

  it('hides unknown database outcomes behind refused_poll', async () => {
    state.castResult = { outcome: 'db_exploded: relation x', poll: null };
    const res = await vote('{"optionId":"a"}');
    const text = await res.text();
    expect(text).not.toContain('db_exploded');
    expect(JSON.parse(text).outcome).toBe('refused_poll');
  });

  it('duplicate vote: the same choice succeeds again, a different choice conflicts', async () => {
    state.castResult = { outcome: 'repeat', poll: null };
    expect((await vote('{"optionId":"a"}')).status).toBe(200);
    state.castResult = { outcome: 'conflict', poll: null };
    const res = await vote('{"optionId":"b"}');
    expect(res.status).toBe(409);
    expect((await res.json()).outcome).toBe('conflict');
  });

  it('is 429 with Retry-After on either vote limit and never reaches castVote', async () => {
    for (const action of ['viewer_vote', 'viewer_vote_ip']) {
      state.rateFail = action;
      const res = await vote('{"optionId":"a"}');
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('12');
    }
    expect(state.castCalls).toEqual([]);
  });

  it('accepts a poll id in the path', async () => {
    await vote('{"optionId":"a"}', { pollId: POLL });
    expect(state.castCalls[0]?.[0]).toBe(POLL);
    expect(state.snapshotCalls).toEqual([]);
  });
});


describe('round 2 public route boundaries', () => {
  it.each(['creator_public_ip', 'viewer_vote_ip'])('vote %s stops before cookie database work', async (action) => {
    state.rateFail = action;
    expect((await vote('{"optionId":"a"}')).status).toBe(429);
    expect(state.dbCalls).toBe(0);
    expect(state.snapshotCalls).toEqual([]);
    expect(state.castCalls).toEqual([]);
  });

  it('snapshot IP limit stops before cookie database work', async () => {
    state.rateFail = 'creator_public_ip';
    expect((await get()).status).toBe(429);
    expect(state.dbCalls).toBe(0);
    expect(state.snapshotCalls).toEqual([]);
  });

  it('snapshot uses the read budget only after a verified cookie', async () => {
    expect((await get('current', cookies({ omitAudience: true }))).status).toBe(403);
    expect(state.rateCalls).toEqual([['creator_public_ip', '203.0.113.9']]);
  });

  it.each([undefined, '1'])('caps oversized valid JSON even with absent or false Content-Length (%s)', async (length) => {
    const headers: Record<string, string> = { host: 'localhost:3000', origin: ORIGIN, cookie: cookies() };
    if (length !== undefined) headers['content-length'] = length;
    const res = await votePOST(new Request(`${ORIGIN}/api/creator/polls/current/vote?s=${STORY}&c=${CREATOR}`, {
      method: 'POST', headers, body: ' '.repeat(257) + '{"optionId":"a"}',
    }), { params: Promise.resolve({ pollId: 'current' }) });
    expect(res.status).toBe(400);
    expect(state.castCalls).toEqual([]);
  });

  it('rejects oversized Content-Length without opening the body stream', async () => {
    const request = new Request(`${ORIGIN}/api/creator/polls/current/vote?s=${STORY}&c=${CREATOR}`, {
      method: 'POST', headers: { host: 'localhost:3000', origin: ORIGIN, cookie: cookies(), 'content-length': '999' }, body: '{"optionId":"a"}',
    });
    const read = vi.spyOn(request.body!, 'getReader');
    expect((await votePOST(request, { params: Promise.resolve({ pollId: 'current' }) })).status).toBe(400);
    expect(read).not.toHaveBeenCalled();
    expect(state.castCalls).toEqual([]);
  });

  it('stops consuming a chunked body as soon as it exceeds the byte cap', async () => {
    let reads = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) { reads++; controller.enqueue(new Uint8Array(257).fill(32)); },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const request = new Request(`${ORIGIN}/api/creator/polls/current/vote?s=${STORY}&c=${CREATOR}`, {
      method: 'POST', headers: { host: 'localhost:3000', origin: ORIGIN, cookie: cookies() }, body: stream, duplex: 'half',
    } as RequestInit);
    expect((await votePOST(request, { params: Promise.resolve({ pollId: 'current' }) })).status).toBe(400);
    expect(reads).toBe(1);
    expect(cancelled).toBe(true);
  });

  it('accepts the public forwarded host through a TLS-terminating proxy', async () => {
    const res = await votePOST(new Request(`${ORIGIN}/api/creator/polls/current/vote?s=${STORY}&c=${CREATOR}`, {
      method: 'POST', headers: { host: 'internal:3000', origin: 'https://public.example', 'x-forwarded-host': 'public.example, internal:3000', cookie: cookies() }, body: '{"optionId":"a"}',
    }), { params: Promise.resolve({ pollId: 'current' }) });
    expect(res.status).toBe(200);
    expect(state.castCalls).toHaveLength(1);
  });
});


describe('same-origin host comparison', () => {
  it.each([
    ['https://public.example', 'public.example', null, true],
    ['http://public.example', 'public.example', null, true],
    ['https://PUBLIC.example', 'Public.Example:443', null, true],
    ['http://public.example:80', 'PUBLIC.EXAMPLE:80', null, true],
    ['https://public.example:443', 'PUBLIC.EXAMPLE', null, true],
    ['http://public.example', 'public.example:443', null, false],
    ['https://evil.example', 'public.example', null, false],
    ['https://public.example:444', 'public.example', null, false],
    [null, 'public.example', null, false],
    ['null', 'public.example', null, false],
    ['not a URL', 'public.example', null, false],
    ['https://public.example', 'internal:3000', 'public.example, internal:3000', true],
    ['https://public.example', 'public.example', 'evil.example, public.example', false],
    ['https://public.example', null, null, false],
    ['https://public.example', 'public.example', '', false],
  ])('compares Origin %s to Host %s and forwarded host %s', (origin, host, forwarded, expected) => {
    expect(isSameOrigin(origin, host, forwarded)).toBe(expected);
  });
});
