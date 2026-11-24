import 'server-only';

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Audience identity for viewer links and polls.
 *
 * One secret, CREATOR_SESSION_SECRET. Missing or shorter than 32 characters
 * means every function here reports 'unavailable': there is no default secret.
 *
 * This module takes and returns cookie VALUES (and the attributes to set them
 * with). Reading and writing real request cookies belongs to the routes.
 *
 * The voter digest is an HMAC over a purpose label, story, creator and the
 * browser identity (or the validated user id when the poll requires sign-in).
 * It never includes the link token, so rotating a link grants no second vote.
 */

export const BROWSER_COOKIE_NAME = 'sf_viewer_id';
const AUDIENCE_COOKIE_PREFIX = 'sf_audience';
export const AUDIENCE_COOKIE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const MIN_SECRET_LENGTH = 32;
const TOKEN_BYTES = 32;
const BROWSER_ID_BYTES = 24;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const HEX64 = /^[0-9a-f]{64}$/;

export type AudienceFailure = 'unavailable' | 'invalid' | 'sign_in_required';
export type AudienceResult<T> = { ok: true; value: T } | { ok: false; reason: AudienceFailure };

function ok<T>(value: T): AudienceResult<T> {
  return { ok: true, value };
}
function fail(reason: AudienceFailure): { ok: false; reason: AudienceFailure } {
  return { ok: false, reason };
}

function secretKey(): Buffer | null {
  const secret = process.env.CREATOR_SESSION_SECRET;
  if (secret === undefined || secret.length < MIN_SECRET_LENGTH) return null;
  return Buffer.from(secret, 'utf8');
}

/** True when the secret is present and long enough. */
export function isAudienceAvailable(): boolean {
  return secretKey() !== null;
}

function mac(key: Buffer, purpose: string, parts: readonly string[]): Buffer {
  return createHmac('sha256', key).update([purpose, ...parts].join('\n'), 'utf8').digest();
}

/** Equal-length buffers only; anything else is simply unequal. */
function equalFixed(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

const TOKEN_LENGTH = Math.ceil((TOKEN_BYTES * 4) / 3);
const BROWSER_ID_LENGTH = Math.ceil((BROWSER_ID_BYTES * 4) / 3);

/** A new raw link token: 32 random bytes, base64url. Shown once, never stored. */
export function issueLinkToken(): AudienceResult<{ token: string; hash: string }> {
  if (secretKey() === null) return fail('unavailable');
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  return ok({ token, hash: createHash('sha256').update(token, 'utf8').digest('hex') });
}

/** SHA-256 hex of a raw token, the only form the database sees. */
export function hashLinkToken(token: string): AudienceResult<string> {
  if (secretKey() === null) return fail('unavailable');
  if (token.length !== TOKEN_LENGTH || !BASE64URL.test(token)) return fail('invalid');
  return ok(createHash('sha256').update(token, 'utf8').digest('hex'));
}

/** A fresh random browser identity for the long-lived cookie. */
export function newBrowserId(): AudienceResult<string> {
  if (secretKey() === null) return fail('unavailable');
  return ok(randomBytes(BROWSER_ID_BYTES).toString('base64url'));
}

/** The browser identity if the cookie value has the shape we issue, else null. */
export function parseBrowserId(value: string | undefined): string | null {
  if (value === undefined) return null;
  if (value.length !== BROWSER_ID_LENGTH || !BASE64URL.test(value)) return null;
  return value;
}

export interface AudienceCookieOptions {
  httpOnly: true;
  secure: boolean;
  sameSite: 'lax';
  path: '/';
  maxAge: number;
}

/** Attributes for both audience cookies. Secure everywhere except localhost. */
export function audienceCookieOptions(hostname: string): AudienceCookieOptions {
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
  return { httpOnly: true, secure: !local, sameSite: 'lax', path: '/', maxAge: AUDIENCE_COOKIE_MAX_AGE_SECONDS };
}

export interface AudienceBinding {
  storyId: string;
  creatorId: string;
  /** SHA-256 hex of the current viewer token. */
  viewerTokenHash: string;
  /** The browser identity this cookie is issued to. */
  browserId: string;
}

function bindingValid(binding: AudienceBinding): boolean {
  return (
    UUID.test(binding.storyId) &&
    UUID.test(binding.creatorId) &&
    HEX64.test(binding.viewerTokenHash) &&
    parseBrowserId(binding.browserId) !== null
  );
}

function bindingParts(binding: AudienceBinding, expiresAt: number): string[] {
  return [
    binding.storyId.toLowerCase(),
    binding.creatorId.toLowerCase(),
    binding.viewerTokenHash.toLowerCase(),
    binding.browserId,
    String(expiresAt),
  ];
}

/**
 * Audience cookie name for one story and creator: a short, non-secret suffix
 * lets one browser hold cookies for several creators side by side.
 */
export function audienceCookieName(storyId: string, creatorId: string): string {
  const suffix = createHash('sha256')
    .update(`${storyId.toLowerCase()}\n${creatorId.toLowerCase()}`, 'utf8')
    .digest('hex')
    .slice(0, 8);
  return `${AUDIENCE_COOKIE_PREFIX}_${suffix}`;
}

/**
 * Signed audience cookie value, `v2.<expiry seconds>.<mac>`. The MAC covers
 * story, creator, viewer-token hash, browser identity and the expiry, so none
 * of them can be swapped. `nowMs` is passed in so tests control the clock.
 */
export function signAudienceCookie(binding: AudienceBinding, nowMs: number): AudienceResult<string> {
  const key = secretKey();
  if (key === null) return fail('unavailable');
  if (!bindingValid(binding)) return fail('invalid');
  const expiresAt = Math.floor(nowMs / 1000) + AUDIENCE_COOKIE_MAX_AGE_SECONDS;
  const tag = mac(key, 'audience-cookie', bindingParts(binding, expiresAt)).toString('base64url');
  return ok(`v2.${expiresAt}.${tag}`);
}

/**
 * True only when the cookie was signed for exactly this story, creator, token
 * hash and browser, and has not expired. After a rotation the old cookie stops
 * matching, which is the point: the viewer must come back through the new link.
 */
export function verifyAudienceCookie(
  value: string | undefined,
  binding: AudienceBinding,
  nowMs: number,
): AudienceResult<boolean> {
  const key = secretKey();
  if (key === null) return fail('unavailable');
  if (value === undefined || !bindingValid(binding)) return ok(false);
  const [version, expiry, encoded, extra] = value.split('.');
  if (
    version !== 'v2' ||
    expiry === undefined ||
    encoded === undefined ||
    extra !== undefined ||
    !/^[0-9]{1,12}$/.test(expiry) ||
    !BASE64URL.test(encoded)
  ) {
    return ok(false);
  }
  const expiresAt = Number(expiry);
  const presented = Buffer.from(encoded, 'base64url');
  const expected = mac(key, 'audience-cookie', bindingParts(binding, expiresAt));
  if (!equalFixed(presented, expected)) return ok(false);
  return ok(Math.floor(nowMs / 1000) < expiresAt);
}

export interface VoterIdentity {
  storyId: string;
  creatorId: string;
  /** From the browser cookie. */
  browserId: string | null;
  /** Verified signed-in user id; required when the poll requires sign-in. */
  userId: string | null;
  requireSignIn: boolean;
}

/**
 * The voter digest, 64 hex characters. Sign-in mode uses the validated user id
 * and refuses an anonymous viewer; open mode uses the browser identity.
 */
export function voterDigest(identity: VoterIdentity): AudienceResult<string> {
  const key = secretKey();
  if (key === null) return fail('unavailable');
  if (!UUID.test(identity.storyId) || !UUID.test(identity.creatorId)) return fail('invalid');
  let label: string;
  let subject: string;
  if (identity.requireSignIn) {
    if (identity.userId === null || identity.userId === '') return fail('sign_in_required');
    if (!UUID.test(identity.userId)) return fail('invalid');
    label = 'user';
    subject = identity.userId.toLowerCase();
  } else {
    const browserId = parseBrowserId(identity.browserId ?? undefined);
    if (browserId === null) return fail('invalid');
    label = 'browser';
    subject = browserId;
  }
  const digest = mac(key, 'voter-digest', [identity.storyId.toLowerCase(), identity.creatorId.toLowerCase(), label, subject]);
  return ok(digest.toString('hex'));
}
