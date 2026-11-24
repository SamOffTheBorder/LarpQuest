import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  rpcCalls: [] as { name: string; args: Record<string, unknown> }[],
  rpcResults: {} as Record<string, unknown>,
  access: { allowed: true } as { allowed: boolean; reasons?: string[] },
  accessCalls: [] as unknown[][],
  rateCalls: [] as unknown[][],
  linkRow: null as unknown,
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ name, args });
      return Promise.resolve({ data: state.rpcResults[name] ?? null, error: null });
    },
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: () => Promise.resolve({ data: state.linkRow, error: null }),
      };
      return chain;
    },
  }),
}));
vi.mock('./settings', () => ({
  getCreatorAccess: (...args: unknown[]) => {
    state.accessCalls.push(args);
    return Promise.resolve(state.access);
  },
}));
vi.mock('@/lib/rate-limit', () => ({
  assertWithinRateLimit: (...args: unknown[]) => {
    state.rateCalls.push(args);
    return Promise.resolve();
  },
}));

import {
  creatorMayServe,
  currentViewerLinkHash,
  isViewerLinkCurrent,
  resolveLinkToken,
  revokeLink,
  rotateLink,
} from './links';
import { STREAM_OVERLAY_PLUGIN, VIEWER_LINKS_PLUGIN, VIEWER_POLLS_PLUGIN } from './registry';

const STORY = '11111111-1111-4111-8111-111111111111';
const CREATOR = '22222222-2222-4222-8222-222222222222';
const SECRET = 'x'.repeat(40);
const HASH = 'a'.repeat(64);

beforeEach(() => {
  state.rpcCalls = [];
  state.rpcResults = {};
  state.access = { allowed: true };
  state.accessCalls = [];
  state.rateCalls = [];
  state.linkRow = null;
  process.env.CREATOR_SESSION_SECRET = SECRET;
});
afterEach(() => {
  delete process.env.CREATOR_SESSION_SECRET;
});

describe('rotateLink', () => {
  it('returns the raw token once and sends only its hash to the database', async () => {
    state.rpcResults.rotate_creator_link_token = { outcome: 'success' };
    const result = await rotateLink(STORY, CREATOR, 'viewer');
    expect(result.outcome).toBe('success');
    const token = (result as { token: string }).token;
    expect(token).toHaveLength(43);
    const call = state.rpcCalls[0];
    expect(call?.name).toBe('rotate_creator_link_token');
    expect(call?.args.p_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(call?.args)).not.toContain(token);
    expect(call?.args).toMatchObject({ p_story_id: STORY, p_creator_id: CREATOR, p_kind: 'viewer' });
  });

  it('checks access for the right plugin per kind, before the rate limit and the database', async () => {
    state.access = { allowed: false, reasons: ['not_approved'] };
    expect(await rotateLink(STORY, CREATOR, 'viewer')).toEqual({ outcome: 'refused_access', reasons: ['not_approved'] });
    expect(await rotateLink(STORY, CREATOR, 'overlay')).toMatchObject({ outcome: 'refused_access' });
    expect(state.accessCalls.map((c) => c[2])).toEqual([VIEWER_LINKS_PLUGIN, STREAM_OVERLAY_PLUGIN]);
    expect(state.rateCalls).toEqual([]);
    expect(state.rpcCalls).toEqual([]);
  });

  it('applies the creator_link_create limit keyed by actor and story', async () => {
    state.rpcResults.rotate_creator_link_token = { outcome: 'success' };
    await rotateLink(STORY, CREATOR, 'overlay');
    expect(state.rateCalls).toEqual([['creator_link_create', `${CREATOR}:${STORY}`]]);
  });

  it('is unavailable without the secret and never calls the database', async () => {
    delete process.env.CREATOR_SESSION_SECRET;
    expect(await rotateLink(STORY, CREATOR, 'viewer')).toEqual({ outcome: 'unavailable' });
    expect(state.rpcCalls).toEqual([]);
  });

  it('reports database refusals without a token', async () => {
    state.rpcResults.rotate_creator_link_token = { outcome: 'conflict' };
    expect(await rotateLink(STORY, CREATOR, 'viewer')).toEqual({ outcome: 'conflict' });
    state.rpcResults.rotate_creator_link_token = { outcome: 'something_new' };
    const unknown = await rotateLink(STORY, CREATOR, 'viewer');
    expect(unknown.outcome).not.toBe('success');
    expect('token' in unknown).toBe(false);
  });
});

describe('revokeLink', () => {
  it('passes the actor as both creator and actor and returns the outcome', async () => {
    state.rpcResults.revoke_creator_link_token = { outcome: 'repeat' };
    expect(await revokeLink(STORY, CREATOR, 'overlay')).toEqual({ outcome: 'repeat' });
    expect(state.rpcCalls[0]?.args).toEqual({
      p_story_id: STORY,
      p_creator_id: CREATOR,
      p_kind: 'overlay',
      p_actor_id: CREATOR,
    });
  });

  it('needs no plugin access, so a creator who lost approval can still switch links off', async () => {
    state.access = { allowed: false, reasons: ['not_approved'] };
    state.rpcResults.revoke_creator_link_token = { outcome: 'success' };
    expect(await revokeLink(STORY, CREATOR, 'viewer')).toEqual({ outcome: 'success' });
    expect(state.accessCalls).toEqual([]);
  });
});

describe('resolveLinkToken', () => {
  const token = 'A'.repeat(43);

  it('resolves a current token of the asked kind and returns its hash', async () => {
    state.rpcResults.resolve_creator_link_token = {
      outcome: 'ok',
      story_id: STORY,
      creator_id: CREATOR,
      kind: 'viewer',
      current: true,
    };
    const result = await resolveLinkToken(token, 'viewer');
    expect(result).toMatchObject({ status: 'ok', storyId: STORY, creatorId: CREATOR });
    expect((result as { tokenHash: string }).tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('treats unknown, stale, wrong-kind and malformed tokens identically as not_found', async () => {
    state.rpcResults.resolve_creator_link_token = { outcome: 'unknown', current: false };
    expect(await resolveLinkToken(token, 'viewer')).toEqual({ status: 'not_found' });
    state.rpcResults.resolve_creator_link_token = {
      outcome: 'ok',
      story_id: STORY,
      creator_id: CREATOR,
      kind: 'viewer',
      current: false,
    };
    expect(await resolveLinkToken(token, 'viewer')).toEqual({ status: 'not_found' });
    state.rpcResults.resolve_creator_link_token = {
      outcome: 'ok',
      story_id: STORY,
      creator_id: CREATOR,
      kind: 'overlay',
      current: true,
    };
    expect(await resolveLinkToken(token, 'viewer')).toEqual({ status: 'not_found' });
    state.rpcCalls = [];
    expect(await resolveLinkToken('short', 'viewer')).toEqual({ status: 'not_found' });
    expect(state.rpcCalls).toEqual([]);
  });

  it('viewer tokens need the secret; overlay tokens do not', async () => {
    delete process.env.CREATOR_SESSION_SECRET;
    expect(await resolveLinkToken(token, 'viewer')).toEqual({ status: 'unavailable' });
    state.rpcResults.resolve_creator_link_token = {
      outcome: 'ok',
      story_id: STORY,
      creator_id: CREATOR,
      kind: 'overlay',
      current: true,
    };
    expect(await resolveLinkToken(token, 'overlay')).toMatchObject({ status: 'ok' });
  });
});

describe('current viewer link', () => {
  it('returns the hash, or null for a missing or revoked link', async () => {
    state.linkRow = { viewer_token_hash: HASH, revoked_at: null };
    expect(await currentViewerLinkHash(STORY, CREATOR)).toBe(HASH);
    expect(await isViewerLinkCurrent(STORY, CREATOR, HASH)).toBe(true);
    expect(await isViewerLinkCurrent(STORY, CREATOR, 'b'.repeat(64))).toBe(false);
    state.linkRow = { viewer_token_hash: HASH, revoked_at: '2026-11-22T00:00:00Z' };
    expect(await currentViewerLinkHash(STORY, CREATOR)).toBeNull();
    state.linkRow = null;
    expect(await currentViewerLinkHash(STORY, CREATOR)).toBeNull();
  });
});

describe('creatorMayServe', () => {
  it('checks the polls plugin for viewers and the overlay plugin for overlays', async () => {
    await creatorMayServe(STORY, CREATOR, 'viewer');
    await creatorMayServe(STORY, CREATOR, 'overlay');
    expect(state.accessCalls.map((c) => c[2])).toEqual([VIEWER_POLLS_PLUGIN, STREAM_OVERLAY_PLUGIN]);
    state.access = { allowed: false, reasons: ['disabled'] };
    expect(await creatorMayServe(STORY, CREATOR, 'viewer')).toBe(false);
  });
});
