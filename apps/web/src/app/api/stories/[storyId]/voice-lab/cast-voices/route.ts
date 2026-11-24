import { NextResponse } from 'next/server';

import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { requireUserForApi } from '@/lib/auth';
import { listEntities } from '@/lib/engine/entities';
import { requireRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { voiceCastRepo } from '@/lib/voice-lab/cast-repo';
import { handleCastVoices } from '@/lib/voice-lab/cast-voices-handler';

export async function POST(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    // handled as an invalid request below
  }
  const result = await handleCastVoices(
    {
      getUserId: async () => (await requireUserForApi())?.id ?? null,
      assertOwnerOrGm: (id, userId) => requireRole(id, userId, ['owner', 'gm']),
      loadModelConfig: async (id, userId) => (await getStory(id, userId)).modelConfig,
      listEntities,
      castRepo: voiceCastRepo,
      gatewayDeps: async (id, userId) => ({
        apiKey: (await resolveStoryApiKey(id)).key,
        usage: createUsageRecorder(id, userId),
        budget: createBudgetGuard(id, userId),
      }),
    },
    storyId,
    body,
  );
  return NextResponse.json(result.body, { status: result.status });
}
