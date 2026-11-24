import { revokeLink, rotateLink, type LinkKind, type RevokeLinkOutcome, type RotateLinkOutcome } from '@/lib/creator/links';

/**
 * The only file in this app that calls links.ts. If a signature changes, this
 * is the one place to edit. The raw token leaves this module only inside the
 * path of the one-time result.
 */

const PATH_PREFIX: Record<LinkKind, string> = { viewer: '/viewers', overlay: '/overlay' };

export type RotateResult =
  | { ok: true; path: string }
  | { ok: false; outcome: Exclude<RotateLinkOutcome, { outcome: 'success' }> };

export async function callRotateLink(storyId: string, actorId: string, kind: LinkKind): Promise<RotateResult> {
  const result = await rotateLink(storyId, actorId, kind);
  if (result.outcome === 'success') return { ok: true, path: `${PATH_PREFIX[kind]}/${result.token}` };
  return { ok: false, outcome: result };
}

export async function callRevokeLink(storyId: string, actorId: string, kind: LinkKind): Promise<RevokeLinkOutcome> {
  return revokeLink(storyId, actorId, kind);
}
