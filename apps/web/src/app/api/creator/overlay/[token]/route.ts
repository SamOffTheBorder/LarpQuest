import { createHash } from 'node:crypto';

import { creatorMayServe, resolveLinkToken } from '@/lib/creator/links';
import { readPollSnapshot } from '@/lib/creator/polls';
import {
  publicJson,
  publicRateLimited,
  publicServerError,
  publicUnavailable,
} from '@/lib/creator/public-http';
import { buildPublicPoll } from '@/lib/creator/public-view';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';
import { callerIp } from '@/lib/request-ip';

/**
 * Read-only overlay feed for streaming software. The token is in the URL on
 * every request. No cookie is read or set, no vote is possible, and the body is
 * only the public poll view. It does not need CREATOR_SESSION_SECRET: overlay
 * tokens are hashed without it (see resolveLinkToken).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }): Promise<Response> {
  try {
    await assertWithinRateLimit('creator_public_ip', await callerIp());
    const { token } = await params;
    await assertWithinRateLimit('creator_public_read', createHash('sha256').update(token, 'utf8').digest('hex'));
    const resolved = await resolveLinkToken(token, 'overlay');
    if (resolved.status === 'unavailable') return publicUnavailable();
    if (resolved.status !== 'ok') return publicJson({ error: 'denied' }, 403);
    if (!(await creatorMayServe(resolved.storyId, resolved.creatorId, 'overlay'))) {
      return publicJson({ error: 'denied' }, 403);
    }
    const snapshot = await readPollSnapshot(resolved.storyId, resolved.creatorId);
    return publicJson({ poll: buildPublicPoll(snapshot) });
  } catch (error) {
    if (error instanceof RateLimitExceededError) return publicRateLimited(error);
    return publicServerError();
  }
}
