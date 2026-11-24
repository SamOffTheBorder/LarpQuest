import type { FreeModel } from '@/lib/ai/openrouter-models';
import type { LocalModel } from '@/lib/ai/ollama-models';
import { filterExperimentalModelOptions, RECOMMENDED_FREE_MODEL, type ModelConfig } from '@/lib/ai/roles';

/**
 * A quick, low-cost routing profile for stories that do not need the default
 * premium models on every role. The narrator stays on OpenRouter (so it can
 * stream from the hosted provider), while bookkeeping and consistency checks
 * prefer a local Qwen/Dolphin model when Ollama is available.
 */
export const FAST_FREE_PROFILE = 'fast-free' as const;
export type PerformanceProfile = typeof FAST_FREE_PROFILE;

const FREE_MODEL_PREFERENCES = [
  'qwen',
  'gemini',
  'llama',
  'deepseek',
  'mistral',
] as const;

// These are only used when the OpenRouter catalog is temporarily unavailable.
// The picker and the server action both prefer the live catalog whenever it
// responds, so a retired id does not become a permanent default.
const FREE_FALLBACKS = [
  RECOMMENDED_FREE_MODEL,
] as const;

function chooseFreeModel(models: readonly FreeModel[]): string {
  for (const preference of FREE_MODEL_PREFERENCES) {
    const match = models.find((model) => model.id.toLowerCase().includes(preference));
    if (match !== undefined) return match.id;
  }

  return models[0]?.id ?? FREE_FALLBACKS[0];
}

function chooseLocalModel(models: readonly LocalModel[], preferences: readonly string[]): string | null {
  for (const preference of preferences) {
    const match = models.find((model) => model.id.toLowerCase().includes(preference));
    if (match !== undefined) return match.id;
  }

  return models[0]?.id ?? null;
}

export function buildFastFreeModelConfig(
  freeModels: readonly FreeModel[],
  localModels: readonly LocalModel[],
): ModelConfig {
  const hosted = chooseFreeModel(filterExperimentalModelOptions(freeModels));
  const localBookkeeping = chooseLocalModel(filterExperimentalModelOptions(localModels), ['qwen', 'llama', 'mistral']);
  const localStrict = chooseLocalModel(filterExperimentalModelOptions(localModels), ['dolphin', 'qwen', 'llama', 'mistral']);
  const bookkeeping = localBookkeeping ?? hosted;
  const strict = localStrict ?? hosted;

  return {
    researcher: hosted,
    arc_planner: strict,
    beat_checker: strict,
    premise: hosted,
    character_designer: hosted,
    world_builder: hosted,
    narrator: hosted,
    validator: strict,
    extractor: bookkeeping,
    summarizer: bookkeeping,
    voice_caster: bookkeeping,
    gatekeeper: strict,
    moderator: strict,
  };
}

export function describeFastFreeModelConfig(config: ModelConfig): string {
  const localRoles = (['validator', 'extractor', 'summarizer', 'voice_caster', 'gatekeeper', 'moderator'] as const)
    .filter((role) => config[role]?.startsWith('ollama/'));

  return localRoles.length > 0
    ? `Fast profile applied. Narration uses a free OpenRouter model; ${localRoles.length} consistency/data role${localRoles.length === 1 ? '' : 's'} use Ollama locally.`
    : 'Fast profile applied. All text roles use the fastest available free OpenRouter model.';
}
