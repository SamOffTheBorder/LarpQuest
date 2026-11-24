import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import {
  AUDIENCE_COOKIE_MAX_AGE_SECONDS,
  audienceCookieName,
  audienceCookieOptions,
  hashLinkToken,
  isAudienceAvailable,
  issueLinkToken,
  newBrowserId,
  parseBrowserId,
  signAudienceCookie,
  verifyAudienceCookie,
  voterDigest,
} from './audience';

const SECRET = 'test-secret-that-is-at-least-thirty-two-chars';
const STORY = '11111111-1111-4111-8111-111111111111';
const CREATOR = '22222222-2222-4222-8222-222222222222';
const CREATOR_B = '33333333-3333-4333-8333-333333333333';
const USER = '44444444-4444-4444-8444-444444444444';
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function browserId(): string {
  const result = newBrowserId();
  if (!result.ok) throw new Error('unavailable');
  return result.value;
}

const NOW = Date.UTC(2026, 10, 22, 12, 0, 0);

let fixedBrowser = '';
function bind() {
  if (fixedBrowser === '') fixedBrowser = browserId();
  return { storyId: STORY, creatorId: CREATOR, viewerTokenHash: HASH_A, browserId: fixedBrowser };
}

function open(id: string | null, creatorId = CREATOR) {
  return voterDigest({ storyId: STORY, creatorId, browserId: id, userId: null, requireSignIn: false });
}

describe('audience', () => {
  const original = process.env.CREATOR_SESSION_SECRET;
  beforeEach(() => {
    process.env.CREATOR_SESSION_SECRET = SECRET;
  });
  afterEach(() => {
    if (original === undefined) delete process.env.CREATOR_SESSION_SECRET;
    else process.env.CREATOR_SESSION_SECRET = original;
  });

  it('reports unavailable everywhere when the secret is missing', () => {
    delete process.env.CREATOR_SESSION_SECRET;
    const binding = { storyId: STORY, creatorId: CREATOR, viewerTokenHash: HASH_A, browserId: 'x'.repeat(32) };
    expect(isAudienceAvailable()).toBe(false);
    expect(issueLinkToken()).toEqual({ ok: false, reason: 'unavailable' });
    expect(hashLinkToken('x'.repeat(43))).toEqual({ ok: false, reason: 'unavailable' });
    expect(newBrowserId()).toEqual({ ok: false, reason: 'unavailable' });
    expect(signAudienceCookie(binding, NOW)).toEqual({ ok: false, reason: 'unavailable' });
    expect(verifyAudienceCookie('v2.1.x', binding, NOW)).toEqual({ ok: false, reason: 'unavailable' });
    expect(open('x')).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('reports unavailable when the secret is shorter than 32 characters', () => {
    process.env.CREATOR_SESSION_SECRET = 'a'.repeat(31);
    expect(isAudienceAvailable()).toBe(false);
    expect(issueLinkToken().ok).toBe(false);
    process.env.CREATOR_SESSION_SECRET = 'a'.repeat(32);
    expect(isAudienceAvailable()).toBe(true);
  });

  it('issues 32-byte base64url tokens whose hash matches hashLinkToken', () => {
    const issued = issueLinkToken();
    if (!issued.ok) throw new Error('unavailable');
    expect(issued.value.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.value.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashLinkToken(issued.value.token)).toEqual({ ok: true, value: issued.value.hash });
    const other = issueLinkToken();
    if (!other.ok) throw new Error('unavailable');
    expect(other.value.token).not.toBe(issued.value.token);
  });

  it('refuses a malformed token', () => {
    expect(hashLinkToken('short')).toEqual({ ok: false, reason: 'invalid' });
    expect(hashLinkToken('!'.repeat(43))).toEqual({ ok: false, reason: 'invalid' });
  });

  it('F10: accepts an untampered audience cookie and refuses a tampered one', () => {
    const binding = bind();
    const signed = signAudienceCookie(binding, NOW);
    if (!signed.ok) throw new Error('unavailable');
    expect(signed.value).toMatch(/^v2\.[0-9]+\.[A-Za-z0-9_-]+$/);
    expect(verifyAudienceCookie(signed.value, binding, NOW)).toEqual({ ok: true, value: true });
    const [ver, exp, tag] = signed.value.split('.');
    const flipped = `${ver}.${exp}.${tag!.startsWith('A') ? 'B' : 'A'}${tag!.slice(1)}`;
    expect(verifyAudienceCookie(flipped, binding, NOW)).toEqual({ ok: true, value: false });
    expect(verifyAudienceCookie(signed.value + '.extra', binding, NOW)).toEqual({ ok: true, value: false });
    expect(verifyAudienceCookie('v2.', binding, NOW)).toEqual({ ok: true, value: false });
    expect(verifyAudienceCookie('v1.abc', binding, NOW)).toEqual({ ok: true, value: false });
    expect(verifyAudienceCookie('garbage', binding, NOW)).toEqual({ ok: true, value: false });
    expect(verifyAudienceCookie(undefined, binding, NOW)).toEqual({ ok: true, value: false });
  });

  it('F10: binds the cookie to story, creator, token hash and browser', () => {
    const base = bind();
    const signed = signAudienceCookie(base, NOW);
    if (!signed.ok) throw new Error('unavailable');
    for (const wrong of [
      { ...base, storyId: CREATOR },
      { ...base, creatorId: CREATOR_B },
      { ...base, viewerTokenHash: HASH_B },
      { ...base, browserId: browserId() },
    ]) {
      expect(verifyAudienceCookie(signed.value, wrong, NOW)).toEqual({ ok: true, value: false });
    }
  });

  it('F10: expiry is inside the signed data, checked against the passed clock', () => {
    const binding = bind();
    const signed = signAudienceCookie(binding, NOW);
    if (!signed.ok) throw new Error('unavailable');
    const lastSecond = NOW + (AUDIENCE_COOKIE_MAX_AGE_SECONDS - 1) * 1000;
    expect(verifyAudienceCookie(signed.value, binding, lastSecond)).toEqual({ ok: true, value: true });
    const expired = NOW + AUDIENCE_COOKIE_MAX_AGE_SECONDS * 1000;
    expect(verifyAudienceCookie(signed.value, binding, expired)).toEqual({ ok: true, value: false });
    // Pushing the expiry out by hand invalidates the MAC.
    const [, , tag] = signed.value.split('.');
    const forged = `v2.${Math.floor(expired / 1000) + 99999}.${tag}`;
    expect(verifyAudienceCookie(forged, binding, expired)).toEqual({ ok: true, value: false });
  });

  it('F10: cookie name carries a short non-secret suffix that differs per story and creator', () => {
    const a = audienceCookieName(STORY, CREATOR);
    expect(a).toMatch(/^sf_audience_[0-9a-f]{8}$/);
    expect(audienceCookieName(STORY, CREATOR)).toBe(a);
    expect(audienceCookieName(STORY, CREATOR_B)).not.toBe(a);
    expect(audienceCookieName(CREATOR, CREATOR)).not.toBe(a);
  });

  it('does not accept a cookie signed under a different secret', () => {
    const binding = bind();
    const signed = signAudienceCookie(binding, NOW);
    if (!signed.ok) throw new Error('unavailable');
    process.env.CREATOR_SESSION_SECRET = 'another-secret-that-is-also-long-enough-1';
    expect(verifyAudienceCookie(signed.value, binding, NOW)).toEqual({ ok: true, value: false });
  });

  it('gives the same voter digest after a link rotation (the token is not an input)', () => {
    const id = browserId();
    const before = open(id);
    const rotated = signAudienceCookie({ ...bind(), viewerTokenHash: HASH_B }, NOW);
    expect(rotated.ok).toBe(true);
    expect(open(id)).toEqual(before);
    expect(before.ok && /^[0-9a-f]{64}$/.test(before.value)).toBe(true);
    // The identity type has no token field at all.
    expect(voterDigest.length).toBe(1);
  });

  it('gives two creators different digests for the same browser', () => {
    const id = browserId();
    const a = open(id, CREATOR);
    const b = open(id, CREATOR_B);
    expect(a.ok && b.ok && a.value !== b.value).toBe(true);
  });

  it('gives different digests to different browsers', () => {
    const one = open(browserId());
    const two = open(browserId());
    expect(one.ok && two.ok && one.value !== two.value).toBe(true);
  });

  it('uses the user id in sign-in mode regardless of the browser identity', () => {
    const make = () =>
      voterDigest({ storyId: STORY, creatorId: CREATOR, browserId: browserId(), userId: USER, requireSignIn: true });
    const a = make();
    expect(a).toEqual(make());
    expect(a.ok).toBe(true);
    const anon = voterDigest({ storyId: STORY, creatorId: CREATOR, browserId: browserId(), userId: USER, requireSignIn: false });
    expect(anon.ok && a.ok && anon.value !== a.value).toBe(true);
  });

  it('refuses an unsigned viewer when sign-in is required', () => {
    expect(
      voterDigest({ storyId: STORY, creatorId: CREATOR, browserId: browserId(), userId: null, requireSignIn: true }),
    ).toEqual({ ok: false, reason: 'sign_in_required' });
    expect(
      voterDigest({ storyId: STORY, creatorId: CREATOR, browserId: browserId(), userId: 'not-a-uuid', requireSignIn: true }),
    ).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses a missing or malformed browser identity in open mode', () => {
    expect(open(null)).toEqual({ ok: false, reason: 'invalid' });
    expect(parseBrowserId('short')).toBeNull();
    expect(parseBrowserId(undefined)).toBeNull();
    expect(parseBrowserId(browserId())).not.toBeNull();
  });

  it('sets cookie attributes: HttpOnly, SameSite=Lax, 30 days, Secure except on localhost', () => {
    expect(audienceCookieOptions('example.com')).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 2_592_000,
    });
    expect(audienceCookieOptions('localhost').secure).toBe(false);
    expect(audienceCookieOptions('127.0.0.1').secure).toBe(false);
  });
});
