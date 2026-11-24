import { needsNoOpenRouterKey } from '@/lib/ai/roles';

export function shouldSkipRetrieval(model: string, hasKey: boolean): boolean {
  return !hasKey && !needsNoOpenRouterKey(model);
}
