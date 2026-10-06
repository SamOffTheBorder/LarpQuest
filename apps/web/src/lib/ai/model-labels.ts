/**
 * These are explicit naming signals, not a guarantee of model behavior.
 * Keep this conservative: free does not mean uncensored.
 */
export function isLikelyUncensoredModel(modelId: string): boolean {
  return /(?:abliterated|uncensored|heretic|no[-_ ]?refusal)/i.test(modelId);
}

export function labelModel(name: string, modelId: string): string {
  return isLikelyUncensoredModel(modelId) && !/\(uncensored\)/i.test(name)
    ? `${name} (uncensored)`
    : name;
}
