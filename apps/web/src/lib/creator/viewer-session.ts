import 'server-only';

import {
  BROWSER_COOKIE_NAME,
  audienceCookieName,
  parseBrowserId,
  verifyAudienceCookie,
} from './audience';
import { creatorMayServe, currentViewerLinkHash } from './links';
import { readCookie } from './public-http';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ViewerSession =
  | { status: 'ok'; storyId: string; creatorId: string; browserId: string; viewerTokenHash: string }
  | { status: 'denied' }
  | { status: 'unavailable' };

/**
 * Establish who a viewer request is for. The story and creator ids in the
 * query only select which cookie to look at: they authorize nothing until the
 * audience cookie, bound to them, the browser id and the creator's CURRENT
 * viewer link hash, verifies. The creator's access for serving is re-checked on
 * every call. Any failure is the same `denied`.
 */
export async function verifyViewerRequest(request: Request): Promise<ViewerSession> {
  const url = new URL(request.url);
  const storyId = url.searchParams.get('s') ?? '';
  const creatorId = url.searchParams.get('c') ?? '';
  if (!UUID.test(storyId) || !UUID.test(creatorId)) return { status: 'denied' };

  const cookieHeader = request.headers.get('cookie');
  const browserId = parseBrowserId(readCookie(cookieHeader, BROWSER_COOKIE_NAME));
  if (browserId === null) return { status: 'denied' };

  const viewerTokenHash = await currentViewerLinkHash(storyId, creatorId);
  if (viewerTokenHash === null) return { status: 'denied' };

  const verified = verifyAudienceCookie(
    readCookie(cookieHeader, audienceCookieName(storyId, creatorId)),
    { storyId, creatorId, viewerTokenHash, browserId },
    Date.now(),
  );
  if (!verified.ok) return { status: verified.reason === 'unavailable' ? 'unavailable' : 'denied' };
  if (!verified.value) return { status: 'denied' };

  if (!(await creatorMayServe(storyId, creatorId, 'viewer'))) return { status: 'denied' };
  return { status: 'ok', storyId, creatorId, browserId, viewerTokenHash };
}
