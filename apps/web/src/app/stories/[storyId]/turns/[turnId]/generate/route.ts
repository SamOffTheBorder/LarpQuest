import { NextResponse, type NextRequest } from 'next/server';

import { requireUserForApi } from '@/lib/auth';
import { ModelUnavailableError } from '@/lib/ai/gateway';
import { generateTurn, getTurn, lockTurn, recoverStaleGeneration, retryTurn, TurnStateError } from '@/lib/engine/turns';
import { assertWithinRateLimit, RateLimitExceededError } from '@/lib/rate-limit';

/**
 * Streams generation progress as Server-Sent Events.
 *
 * The request stays open until `generateTurn`/`retryTurn` resolves — the same
 * "must fully complete, cannot fire-and-forget" invariant the earlier Server
 * Action version relied on, since an interrupted `generating` turn has no
 * retry path (retry only accepts `failed`). This route just makes the
 * in-flight prose visible to the browser instead of hiding it behind a static
 * "narrator is writing" message.
 *
 * `mode: "lock"` locks the turn before generating (the normal path from
 * `open`); `mode: "retry"` regenerates a `failed` turn's original submissions
 * verbatim. Both are POST, not GET: they mutate state and are not safe to
 * prefetch or cache.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ storyId: string; turnId: string }> },
) {
  const user = await requireUserForApi();

  if (user === null) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await assertWithinRateLimit('turn_generate', user.id);
  } catch (error) {
    if (error instanceof RateLimitExceededError) {
      return NextResponse.json(
        { error: error.message },
        { status: 429, headers: { 'Retry-After': String(error.retryAfterSeconds) } },
      );
    }
    throw error;
  }

  const { turnId } = await params;
  const body = (await request.json().catch(() => ({}))) as { mode?: string };
  const mode = body.mode === 'retry' ? 'retry' : 'lock';

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      let controllerClosed = false;

      function send(event: Record<string, unknown>) {
        if (controllerClosed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
        } catch {
          // The browser may navigate away or cancel the fetch while the
          // provider is still generating. Progress delivery is best-effort;
          // it must not turn a valid generation into a failed turn.
          controllerClosed = true;
        }
      }

      try {
        const turn = await getTurn(turnId, user.id);
        const recovered = turn.status === 'locked';
        if (recovered) {
          await recoverStaleGeneration(turnId, user.id);
        } else if (mode === 'lock') {
          await lockTurn(turnId, user.id);
          send({ type: 'locked' });
        }

        const run = mode === 'retry' || recovered ? retryTurn : generateTurn;
        send({ type: 'started' });

        const result = await run(turnId, user.id, (accumulated) => {
          send({ type: 'chunk', prose: accumulated });
        });

        send({
          type: 'done',
          chapterId: result.chapterId,
          prose: result.prose,
          turnNumber: result.turnNumber,
          generationDurationMs: result.generationDurationMs,
        });
      } catch (error) {
        const message =
          error instanceof TurnStateError || error instanceof Error
            ? error.message
            : 'Generation failed.';
        if (error instanceof ModelUnavailableError) {
          send({
            type: 'error',
            message: error.message,
            modelUnavailable: {
              role: error.role,
              model: error.model,
              recommendedModel: error.recommendedModel,
            },
          });
        } else {
          send({ type: 'error', message });
        }
      } finally {
        if (!controllerClosed) {
          try {
            controller.close();
          } catch {
            // The client already closed the progress stream.
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
