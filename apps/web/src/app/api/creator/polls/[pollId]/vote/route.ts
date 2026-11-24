import { z } from 'zod';

import { voterDigest } from '@/lib/creator/audience';
import { castVote, readPollSnapshot } from '@/lib/creator/polls';
import {
  isSameOrigin,
  readLimitedBody,
  publicJson,
  publicRateLimited,
  publicServerError,
  publicUnavailable,
} from '@/lib/creator/public-http';
import { verifyViewerRequest } from '@/lib/creator/viewer-session';
import { getUser } from '@/lib/auth';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';
import { callerIp } from '@/lib/request-ip';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 256;

const bodySchema = z.object({ optionId: z.string().min(1).max(64) }).strict();

/** Outcomes a viewer's browser may be told about. Anything else is "unavailable". */
const KNOWN_OUTCOMES = new Set([
  'success',
  'repeat',
  'conflict',
  'closed',
  'sign_in_required',
  'unconfirmed',
  'refused_poll',
  'invalid_voter',
  'invalid_option',
]);

async function currentOpenPollId(storyId: string, creatorId: string): Promise<string | null> {
  const snapshot = await readPollSnapshot(storyId, creatorId);
  if (typeof snapshot !== 'object' || snapshot === null) return null;
  const poll = (snapshot as { poll?: unknown }).poll;
  if (typeof poll !== 'object' || poll === null) return null;
  const { id, status } = poll as { id?: unknown; status?: unknown };
  return status === 'open' && typeof id === 'string' && UUID.test(id) ? id : null;
}

function statusFor(outcome: string): number {
  if (outcome === 'success' || outcome === 'repeat' || outcome === 'unconfirmed') return 200;
  if (outcome === 'sign_in_required') return 401;
  if (outcome === 'conflict' || outcome === 'closed') return 409;
  if (outcome === 'refused_poll') return 404;
  return 400;
}

/**
 * Cast one vote. Every id that authorizes comes from the verified audience
 * cookie or the session; the body carries exactly one option id. A cross-origin
 * or origin-less request is refused before anything is read or counted.
 */
export async function POST(request: Request, { params }: { params: Promise<{ pollId: string }> }): Promise<Response> {
  try {
    if (!isSameOrigin(request.headers.get('origin'), request.headers.get('host'), request.headers.get('x-forwarded-host'))) {
      return publicJson({ error: 'forbidden' }, 403);
    }

    const ip = await callerIp();
    await assertWithinRateLimit('creator_public_ip', ip);
    await assertWithinRateLimit('viewer_vote_ip', ip);
    const session = await verifyViewerRequest(request);
    if (session.status === 'unavailable') return publicUnavailable();
    if (session.status !== 'ok') return publicJson({ error: 'denied' }, 403);

    const text = await readLimitedBody(request, MAX_BODY_BYTES);
    if (text === null) return publicJson({ error: 'bad_request' }, 400);
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return publicJson({ error: 'bad_request' }, 400);
    }
    const body = bodySchema.safeParse(json);
    if (!body.success) return publicJson({ error: 'bad_request' }, 400);

    const { pollId: requested } = await params;
    // The public poll view carries no poll id, so the page votes on "current":
    // the creator's open poll, resolved here. A poll that changed since the page
    // drew it fails on option ids, which belong to one poll.
    const pollId = UUID.test(requested) ? requested : await currentOpenPollId(session.storyId, session.creatorId);
    if (pollId === null) return publicJson({ outcome: 'refused_poll', poll: null }, 404);

    const digest = voterDigest({
      storyId: session.storyId,
      creatorId: session.creatorId,
      browserId: session.browserId,
      userId: null,
      requireSignIn: false,
    });
    if (!digest.ok) return publicUnavailable();
    await assertWithinRateLimit('viewer_vote', digest.value);

    const user = await getUser();
    const result = await castVote(
      pollId,
      session.storyId,
      session.creatorId,
      { browserId: session.browserId, userId: user?.id ?? null },
      body.data.optionId,
    );
    const outcome = KNOWN_OUTCOMES.has(result.outcome) ? result.outcome : 'refused_poll';
    return publicJson({ outcome, poll: result.poll }, statusFor(outcome));
  } catch (error) {
    if (error instanceof RateLimitExceededError) return publicRateLimited(error);
    return publicServerError();
  }
}
