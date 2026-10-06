import 'server-only';

/**
 * The list of zero-priced ("free") OpenRouter models, for the story model
 * picker. Fetched from OpenRouter's public models endpoint, filtered to
 * entries whose prompt and completion prices are both "0", and cached
 * in-process for an hour. A fetch or parse failure returns no hosted choices
 * and is not cached: the picker must never recommend a model whose current
 * zero-price status has not been verified.
 */

const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const CACHE_TTL_MS = 60 * 60 * 1000;

export interface FreeModel {
  id: string;
  name: string;
}

/** No unverified hosted model is shown when the live catalog is unavailable. */
export const FALLBACK_FREE_MODELS: FreeModel[] = [];

interface OpenRouterModel {
  id?: string;
  name?: string;
  pricing?: { prompt?: string; completion?: string };
  architecture?: { input_modalities?: string[]; output_modalities?: string[] };
}

interface OpenRouterModelsResponse {
  data?: OpenRouterModel[];
}

let cache: { at: number; models: FreeModel[] } | null = null;

function isFree(model: OpenRouterModel): boolean {
  return model.pricing?.prompt === '0' && model.pricing?.completion === '0';
}

function isTextChatModel(model: OpenRouterModel): boolean {
  // Older catalog entries may not expose modalities; retain them rather than
  // hiding a valid text model. When they do, exclude audio/image-only models
  // from a picker intended for StoryForge's text-generation roles.
  const input = model.architecture?.input_modalities;
  const output = model.architecture?.output_modalities;
  return input === undefined || output === undefined || (input.includes('text') && output.includes('text'));
}

/** Reset the in-process cache. Test-only. */
export function __resetFreeModelsCache(): void {
  cache = null;
}

export async function listFreeModels(): Promise<FreeModel[]> {
  if (cache !== null && Date.now() - cache.at < CACHE_TTL_MS) {
    return cache.models;
  }

  try {
    const response = await fetch(MODELS_URL, { headers: { Accept: 'application/json' } });
    if (!response.ok) {
      return FALLBACK_FREE_MODELS;
    }

    const payload = (await response.json()) as OpenRouterModelsResponse;
    const models = (payload.data ?? [])
      .filter(isFree)
      .filter(isTextChatModel)
      .filter((m) => m.id !== RECOMMENDED_FREE_MODEL)
      .filter((m): m is OpenRouterModel & { id: string } => typeof m.id === 'string' && m.id.length > 0)
      .map((m) => ({ id: m.id, name: m.name ?? m.id }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (models.length === 0) {
      return FALLBACK_FREE_MODELS;
    }

    cache = { at: Date.now(), models };
    return models;
  } catch {
    return FALLBACK_FREE_MODELS;
  }
}
import { RECOMMENDED_FREE_MODEL } from '@/lib/ai/roles';
