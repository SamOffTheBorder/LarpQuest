import 'server-only';

import { createHash } from 'node:crypto';

import { z } from 'zod';

import { assertWithinRateLimit } from '@/lib/rate-limit';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { hashLinkToken, issueLinkToken } from './audience';
import { STREAM_OVERLAY_PLUGIN, VIEWER_LINKS_PLUGIN, VIEWER_POLLS_PLUGIN } from './registry';
import { getCreatorAccess, type CreatorAccessReason } from './settings';

/**
 * Link management for viewer and overlay links.
 *
 * Creator-side functions (rotate, revoke) take the verified signed-in user's id
 * as `actorId`, supplied by the caller from the session and never from request
 * data. The raw token exists only in the return value of rotateLink; the
 * database sees its SHA-256 hash and nothing else. Nothing here logs a token.
 *
 * Which plugin governs which kind of link is data in the maps below, built from
 * the registry's named constants, so no slug literal is written here.
 */

export type LinkKind = 'viewer' | 'overlay';

/** The plugin a creator needs to manage a link of each kind. */
const MANAGE_PLUGIN: Record<LinkKind, string> = {
  viewer: VIEWER_LINKS_PLUGIN,
  overlay: STREAM_OVERLAY_PLUGIN,
};

/** The plugin a creator needs for a link of each kind to be served to the public. */
const SERVE_PLUGIN: Record<LinkKind, string> = {
  viewer: VIEWER_POLLS_PLUGIN,
  overlay: STREAM_OVERLAY_PLUGIN,
};

export type RefusedLinkAccess = { outcome: 'refused_access'; reasons: CreatorAccessReason[] };

export type RotateLinkOutcome =
  | { outcome: 'success'; kind: LinkKind; token: string }
  | { outcome: 'conflict' | 'refused_actor' | 'invalid_kind' | 'invalid_hash' }
  | { outcome: 'unavailable' }
  | RefusedLinkAccess;

export type RevokeLinkOutcome = {
  outcome: 'success' | 'repeat' | 'not_found' | 'refused_actor' | 'invalid_kind';
};

const rotateResultSchema = z.object({ outcome: z.string() }).passthrough();

const resolveResultSchema = z
  .object({
    outcome: z.string(),
    story_id: z.string().optional(),
    creator_id: z.string().optional(),
    kind: z.enum(['viewer', 'overlay']).optional(),
    current: z.boolean().optional(),
  })
  .passthrough();

async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const client = createServiceRoleClient() as unknown as {
    rpc(fn: string, params: Record<string, unknown>): Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await client.rpc(name, args);
  if (error !== null) throw new Error(`Failed to call ${name}: ${error.message}`);
  return data;
}

const ROTATE_OUTCOMES = ['success', 'conflict', 'refused_actor', 'invalid_kind', 'invalid_hash'] as const;

/**
 * Issue a new link of `kind`, replacing the previous one. Returns the raw token
 * exactly once. The creator needs the manage plugin for that kind; the
 * creator_link_create limit applies after the access check.
 */
export async function rotateLink(storyId: string, actorId: string, kind: LinkKind): Promise<RotateLinkOutcome> {
  const access = await getCreatorAccess(storyId, actorId, MANAGE_PLUGIN[kind]);
  if (!access.allowed) return { outcome: 'refused_access', reasons: access.reasons };

  const issued = issueLinkToken();
  if (!issued.ok) return { outcome: 'unavailable' };

  await assertWithinRateLimit('creator_link_create', `${actorId}:${storyId}`);
  const parsed = rotateResultSchema.parse(
    await rpc('rotate_creator_link_token', {
      p_story_id: storyId,
      p_creator_id: actorId,
      p_kind: kind,
      p_token_hash: issued.value.hash,
    }),
  );
  if (parsed.outcome === 'success') return { outcome: 'success', kind, token: issued.value.token };
  const known = ROTATE_OUTCOMES.find((outcome) => outcome === parsed.outcome);
  // Any outcome this code does not know is reported as a refusal, never as success.
  return { outcome: known === undefined || known === 'success' ? 'refused_actor' : known };
}

/**
 * Revoke the link of `kind`. Like cancelling a poll, this needs no plugin
 * access: a creator who has lost approval must still be able to switch their
 * links off. The database requires the actor to be the creator the link is for.
 */
export async function revokeLink(storyId: string, actorId: string, kind: LinkKind): Promise<RevokeLinkOutcome> {
  const parsed = rotateResultSchema.parse(
    await rpc('revoke_creator_link_token', {
      p_story_id: storyId,
      p_creator_id: actorId,
      p_kind: kind,
      p_actor_id: actorId,
    }),
  );
  const known = (['success', 'repeat', 'not_found', 'refused_actor', 'invalid_kind'] as const).find(
    (outcome) => outcome === parsed.outcome,
  );
  return { outcome: known ?? 'refused_actor' };
}

export type ResolvedLink =
  | { status: 'ok'; storyId: string; creatorId: string; tokenHash: string }
  | { status: 'not_found' }
  | { status: 'unavailable' };

/**
 * Resolve a raw token as a link of `kind`. Anything but a current link of
 * exactly that kind (unknown, malformed, rotated, revoked, other kind, creator
 * no longer active) is the same `not_found`, with no ids. `unavailable` means
 * the session secret is missing.
 */
const RAW_TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

/**
 * Overlay links must keep working when the session secret is missing, and the
 * link hash is a plain SHA-256 that does not use the secret, so overlay tokens
 * are hashed here with the same shape check as hashLinkToken. Viewer tokens go
 * through hashLinkToken and so fail closed without the secret.
 */
function hashForKind(rawToken: string, kind: LinkKind): ReturnType<typeof hashLinkToken> {
  if (kind !== 'overlay') return hashLinkToken(rawToken);
  if (!RAW_TOKEN_SHAPE.test(rawToken)) return { ok: false, reason: 'invalid' };
  return { ok: true, value: createHash('sha256').update(rawToken, 'utf8').digest('hex') };
}

export async function resolveLinkToken(rawToken: string, kind: LinkKind): Promise<ResolvedLink> {
  const hashed = hashForKind(rawToken, kind);
  if (!hashed.ok) return { status: hashed.reason === 'unavailable' ? 'unavailable' : 'not_found' };

  const parsed = resolveResultSchema.safeParse(await rpc('resolve_creator_link_token', { p_token_hash: hashed.value }));
  if (!parsed.success) return { status: 'not_found' };
  const result = parsed.data;
  if (
    result.outcome !== 'ok' ||
    result.current !== true ||
    result.kind !== kind ||
    result.story_id === undefined ||
    result.creator_id === undefined
  ) {
    return { status: 'not_found' };
  }
  return { status: 'ok', storyId: result.story_id, creatorId: result.creator_id, tokenHash: hashed.value };
}

/**
 * The creator's current viewer-link hash, or null when there is no link or it
 * is revoked. Used to check an audience cookie against the link as it is now.
 */
export async function currentViewerLinkHash(storyId: string, creatorId: string): Promise<string | null> {
  const { data, error } = await createServiceRoleClient()
    .from('creator_viewer_links')
    .select('viewer_token_hash, revoked_at')
    .eq('story_id', storyId)
    .eq('creator_id', creatorId)
    .maybeSingle();
  if (error !== null) throw new Error(`Failed to read link: ${error.message}`);
  if (data === null || data.revoked_at !== null) return null;
  return data.viewer_token_hash;
}

/** Whether the creator's viewer link is current and has this hash. */
export async function isViewerLinkCurrent(storyId: string, creatorId: string, tokenHash: string): Promise<boolean> {
  const current = await currentViewerLinkHash(storyId, creatorId);
  return current !== null && current === tokenHash;
}

/**
 * The access check that gates serving a link's content to the public: the
 * creator must still hold the plugin for this kind (and its dependencies).
 */
export async function creatorMayServe(storyId: string, creatorId: string, kind: LinkKind): Promise<boolean> {
  const access = await getCreatorAccess(storyId, creatorId, SERVE_PLUGIN[kind]);
  return access.allowed;
}
