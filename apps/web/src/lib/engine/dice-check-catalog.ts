import { ResolutionConfigurationError, type ResolutionModel } from './resolution-models';
import type { EntitySchema } from './schema';

/**
 * Check keys usable for one entity under a resolved resolution model, in the
 * model's own declaration order. Pure: no randomness, no database. A key is
 * usable only when the model's field resolution succeeds for it and the model
 * does not report that the resulting roll would breach its limits.
 */
export function usableCheckKeys(
  model: ResolutionModel,
  schema: EntitySchema,
  entityType: string,
  values: Record<string, unknown>,
): string[] {
  if (!model.automaticChecksEnabled) return [];
  const usable: string[] = [];
  for (const key of Object.keys(model.checks)) {
    try {
      const snapshot = model.resolveField(key, schema, entityType, values);
      if (model.withinRollLimits && !model.withinRollLimits(snapshot)) continue;
      usable.push(key);
    } catch (error) {
      // A configuration error means not usable for this entity; anything else is a bug.
      if (!(error instanceof ResolutionConfigurationError)) throw error;
    }
  }
  return usable;
}
