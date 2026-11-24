import type { GatewayDeps } from '@/lib/ai/gateway';
import type { ModelConfig } from '@/lib/ai/roles';
import { buildSnapshotCharacters, type CastableEntity, type VoiceCastRepo } from '@/lib/voice-lab/cast';
import { castErrorResponse, castVoices, castVoicesRequestSchema } from '@/lib/voice-lab/cast-voices';

export interface CastVoicesHandlerDeps {
  /** Returns the signed-in user id, or null when unauthenticated. */
  getUserId(): Promise<string | null>;
  /** Throws when the user is not an owner or gm of the story. */
  assertOwnerOrGm(storyId: string, userId: string): Promise<void>;
  loadModelConfig(storyId: string, userId: string): Promise<ModelConfig | null | undefined>;
  listEntities(storyId: string, userId: string): Promise<CastableEntity[]>;
  castRepo: Pick<VoiceCastRepo, 'listCastEntityIds'>;
  /** Real gateway deps (key, budget guard, usage recorder); tests pass a fake fetch. */
  gatewayDeps(storyId: string, userId: string): Promise<GatewayDeps> | GatewayDeps;
}

export interface HandlerResponse {
  status: number;
  body: unknown;
}

export async function handleCastVoices(
  deps: CastVoicesHandlerDeps,
  storyId: string,
  rawBody: unknown,
): Promise<HandlerResponse> {
  const userId = await deps.getUserId();
  if (!userId) return { status: 401, body: { error: 'unauthorized' } };
  try {
    await deps.assertOwnerOrGm(storyId, userId);
  } catch {
    return { status: 404, body: { error: 'not found' } };
  }

  const parsed = castVoicesRequestSchema.safeParse(rawBody);
  if (!parsed.success) return { status: 400, body: { error: 'invalid_request', message: 'Send {"voices":[{"id","label","group"}]}.' } };

  try {
    const [entities, castIds, modelConfig] = await Promise.all([
      deps.listEntities(storyId, userId),
      deps.castRepo.listCastEntityIds(storyId),
      deps.loadModelConfig(storyId, userId),
    ]);
    const wanted = parsed.data.entityIds ? new Set(parsed.data.entityIds) : null;
    const characters = buildSnapshotCharacters(entities, castIds).filter((c) => wanted === null || wanted.has(c.entityId));
    const result = await castVoices(await deps.gatewayDeps(storyId, userId), {
      storyId,
      modelConfig,
      characters,
      voices: parsed.data.voices,
    });
    return { status: 200, body: { storyId, ...result } };
  } catch (error) {
    const mapped = castErrorResponse(error);
    return { status: mapped.status, body: mapped.body };
  }
}
