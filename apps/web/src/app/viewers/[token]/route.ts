import { NextResponse } from 'next/server';

import {
  BROWSER_COOKIE_NAME,
  audienceCookieName,
  audienceCookieOptions,
  newBrowserId,
  parseBrowserId,
  signAudienceCookie,
} from '@/lib/creator/audience';
import { resolveLinkToken } from '@/lib/creator/links';
import {
  applyPublicHeaders,
  publicNotFound,
  publicRateLimited,
  publicServerError,
  publicUnavailable,
  readCookie,
} from '@/lib/creator/public-http';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';
import { callerIp } from '@/lib/request-ip';

/**
 * Viewer join. The raw token is in this URL and nowhere after it: the redirect
 * carries only the story and creator ids, which authorize nothing by
 * themselves (the audience cookie set here is what the poll routes verify).
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  try {
    await assertWithinRateLimit('viewer_join', await callerIp());
    const { token } = await params;
    const resolved = await resolveLinkToken(token, 'viewer');
    if (resolved.status === 'unavailable') return publicUnavailable();
    if (resolved.status !== 'ok') return publicNotFound();

    const url = new URL(request.url);
    const existing = parseBrowserId(readCookie(request.headers.get('cookie'), BROWSER_COOKIE_NAME));
    let browserId = existing;
    if (browserId === null) {
      const fresh = newBrowserId();
      if (!fresh.ok) return publicUnavailable();
      browserId = fresh.value;
    }
    const cookie = signAudienceCookie(
      {
        storyId: resolved.storyId,
        creatorId: resolved.creatorId,
        viewerTokenHash: resolved.tokenHash,
        browserId,
      },
      Date.now(),
    );
    if (!cookie.ok) return publicUnavailable();

    const target = new URL('/viewers', url);
    target.searchParams.set('s', resolved.storyId);
    target.searchParams.set('c', resolved.creatorId);
    const response = NextResponse.redirect(target, 303);
    const options = audienceCookieOptions(url.hostname);
    if (existing === null) response.cookies.set(BROWSER_COOKIE_NAME, browserId, options);
    response.cookies.set(audienceCookieName(resolved.storyId, resolved.creatorId), cookie.value, options);
    return applyPublicHeaders(response);
  } catch (error) {
    if (error instanceof RateLimitExceededError) return publicRateLimited(error);
    return publicServerError();
  }
}
