import { AGY_PREFIX, CLAUDE_CODE_PREFIX, OLLAMA_PREFIX, RECOMMENDED_FREE_MODEL } from '@/lib/ai/roles';

/**
 * Route and cost kind for a resolved model id, derived from the route prefix
 * table in roles.ts (OLLAMA_PREFIX, CLAUDE_CODE_PREFIX). Display only.
 *
 * - `claude-code/...` -> Claude subscription (uses the usage limit, no per-call charge)
 * - `ollama/...`      -> local
 * - OpenRouter slug ending in `:free`, the free router, or an id the live
 *   free catalog lists -> free
 * - any other slug with a provider namespace -> paid OpenRouter
 * - anything else (empty, no namespace) -> unknown; never shown as free
 */
export type ModelRoute = 'claude-subscription' | 'agy-subscription' | 'ollama' | 'openrouter' | 'unknown';
export type ModelCostKind = 'subscription' | 'local' | 'free' | 'paid' | 'unknown';

export interface ModelCostInfo {
  route: ModelRoute;
  routeLabel: string;
  kind: ModelCostKind;
  /** Short tag text, e.g. "free model". */
  tag: string;
  /** One-line explanation for tooltips and helper text. */
  detail: string;
}

export function modelCostKind(model: string, freeModelIds: readonly string[] = []): ModelCostInfo {
  const id = model.trim();
  if (id.startsWith(CLAUDE_CODE_PREFIX)) {
    return {
      route: 'claude-subscription',
      routeLabel: 'Claude subscription',
      kind: 'subscription',
      tag: 'subscription (Claude)',
      detail: 'Runs only on this computer and uses your Claude usage limit.',
    };
  }
  if (id.startsWith(AGY_PREFIX)) {
    return {
      route: 'agy-subscription',
      routeLabel: 'Antigravity (this computer)',
      kind: 'subscription',
      tag: 'subscription (Antigravity)',
      detail: 'Runs only on this computer through the image bridge and uses your Antigravity quota. The prompt is sent to Google.',
    };
  }
  if (id.startsWith(OLLAMA_PREFIX)) {
    return {
      route: 'ollama',
      routeLabel: 'Local Ollama',
      kind: 'local',
      tag: 'local (Ollama)',
      detail: 'Runs only on this computer while Ollama is running. No key, no charge.',
    };
  }
  if (id.includes('/') && !id.startsWith('/') && !id.endsWith('/')) {
    const free = id.endsWith(':free') || id === RECOMMENDED_FREE_MODEL || freeModelIds.includes(id);
    return free
      ? {
          route: 'openrouter',
          routeLabel: 'OpenRouter',
          kind: 'free',
          tag: 'free model',
          detail: 'Zero-priced OpenRouter model. Free, but may be rate limited.',
        }
      : {
          route: 'openrouter',
          routeLabel: 'OpenRouter',
          kind: 'paid',
          tag: 'paid (OpenRouter)',
          detail: 'Billed to the OpenRouter key.',
        };
  }
  return {
    route: 'unknown',
    routeLabel: 'Unknown route',
    kind: 'unknown',
    tag: 'cost unknown',
    detail: 'Not a recognised model id; cost cannot be determined.',
  };
}
