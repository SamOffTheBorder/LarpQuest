import 'server-only';

import { RECOMMENDED_FREE_MODEL } from '@/lib/ai/roles';

/**
 * The list of zero-priced ("free") OpenRouter models, for the story model
 * picker. Fetched from OpenRouter's public models endpoint, filtered to
 * entries whose prompt and completion prices are both "0", and cached
 * in-process for an hour. A fetch or parse failure returns a small hardcoded
 * fallback and is not cached, so a transient outage does not pin the app to
 * the fallback for an hour.
 */

const MODELS_URL = 'https://openrouter.ai/api/v1/models';
const CACHE_TTL_MS = 60 * 60 * 1000;

export interface FreeModel {
  id: string;
  name: string;
}

/**
 * The router is used when the live catalog cannot be fetched. Individual
 * provider `:free` slugs are retired frequently, while this OpenRouter-owned
 * id selects from the currently available free catalog.
 */
export const FALLBACK_FREE_MODELS: FreeModel[] = [
  { id: 'openrouter/free', name: 'OpenRouter Free Models Router' },
];

interface OpenRouterModel {
  id?: string;
  name?: string;
  pricing?: { prompt?: string; completion?: string };
}

interface OpenRouterModelsResponse {
  data?: OpenRouterModel[];
}

let cache: { at: number; models: FreeModel[] } | null = null;

function isFree(model: OpenRouterModel): boolean {
  return model.pricing?.prompt === '0' && model.pricing?.completion === '0';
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
      .filter((m): m is OpenRouterModel & { id: string } => typeof m.id === 'string' && m.id.length > 0)
      .map((m) => ({ id: m.id, name: m.name ?? m.id }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (models.length === 0) {
      return FALLBACK_FREE_MODELS;
    }

    const catalog = models.some((model) => model.id === RECOMMENDED_FREE_MODEL)
      ? models
      : [...models, FALLBACK_FREE_MODELS[0]!].sort((a, b) => a.name.localeCompare(b.name));
    cache = { at: Date.now(), models: catalog };
    return catalog;
  } catch {
    return FALLBACK_FREE_MODELS;
  }
}
