import { buildPublicPoll } from '@/lib/creator/public-view';
import { readPollSnapshot } from '@/lib/creator/polls';
import {
  publicJson,
  publicRateLimited,
  publicServerError,
  publicUnavailable,
} from '@/lib/creator/public-http';
import { verifyViewerRequest } from '@/lib/creator/viewer-session';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';

import { callerIp } from '@/lib/request-ip';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Public poll snapshot for a viewer. `pollId` may be a poll id or any other
 * value meaning "the creator's current poll". The response is only the public
 * four-key poll view (or `{ poll: null }`); a denied viewer gets 403 and no data.
 */
export async function GET(request: Request, { params }: { params: Promise<{ pollId: string }> }): Promise<Response> {
  try {
    await assertWithinRateLimit('creator_public_ip', await callerIp());
    const session = await verifyViewerRequest(request);
    if (session.status === 'unavailable') return publicUnavailable();
    if (session.status !== 'ok') return publicJson({ error: 'denied' }, 403);

    await assertWithinRateLimit('creator_public_read', `${session.storyId}:${session.creatorId}:${session.browserId}`);
    const { pollId } = await params;
    const snapshot = await readPollSnapshot(
      session.storyId,
      session.creatorId,
      UUID.test(pollId) ? pollId : undefined,
    );
    return publicJson({ poll: buildPublicPoll(snapshot) });
  } catch (error) {
    if (error instanceof RateLimitExceededError) return publicRateLimited(error);
    return publicServerError();
  }
}
