import { withBaseFields } from '@/lib/engine/base-fields';
import { entitySchemaSchema, type EntitySchema } from '@/lib/engine/schema';
import type { UniverseVersion } from '@/lib/engine/universes';
import { DEFAULT_CONTEXT_POLICY, type ContextPolicy } from '@/lib/memory/schemas';
import type { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Light-weight universe-version reading, kept apart from `universes.ts` so
 * callers that only read (dice, turns) do not pull in the model gateway.
 * The only place besides `universes.ts` allowed to select `entity_schema`.
 */

export interface UniverseVersionRow {
  id: string;
  universe_id: string;
  version: number;
  entity_schema: unknown;
  progression_model: string;
  progression_config: unknown;
  context_policy: unknown;
  canon_bible_summary: unknown;
  canon_bible_rules_only: unknown;
  validation_rules: unknown;
  resolution_model?: string | null;
  resolution_config?: unknown;
  published_at: string;
}

/**
 * Read-time merge of the base character fields (profile-character-library D3).
 * Stored rules: a stored field wins and nothing is rewritten. A value that
 * does not parse is passed through untouched, as before the merge existed.
 */
function mergedEntitySchema(raw: unknown): EntitySchema {
  const value = raw ?? { entity_types: {} };
  const parsed = entitySchemaSchema.safeParse(value);
  return parsed.success ? withBaseFields(parsed.data, 'stored').schema : (value as EntitySchema);
}

export function toUniverseVersion(row: UniverseVersionRow): UniverseVersion {
  return {
    id: row.id,
    universeId: row.universe_id,
    version: row.version,
    entitySchema: mergedEntitySchema(row.entity_schema),
    progressionModel: row.progression_model,
    progressionConfig: (row.progression_config ?? {}) as Record<string, unknown>,
    contextPolicy: (row.context_policy ?? DEFAULT_CONTEXT_POLICY) as ContextPolicy,
    canonBibleSummary: (row.canon_bible_summary ?? null) as Record<string, unknown> | null,
    canonBibleRulesOnly: (row.canon_bible_rules_only ?? null) as Record<string, unknown> | null,
    validationRules: (row.validation_rules ?? []) as Record<string, unknown>[],
    resolutionModel: row.resolution_model ?? 'none',
    resolutionConfig: (row.resolution_config ?? {}) as Record<string, unknown>,
    publishedAt: row.published_at,
  };
}


const UNIVERSE_VERSION_COLUMNS = 'id, universe_id, version, entity_schema, progression_model, progression_config, context_policy, canon_bible_summary, canon_bible_rules_only, validation_rules, resolution_model, resolution_config, published_at';

/** A failed read; keeps the database error code so callers can map it. */
export class UniverseVersionReadError extends Error {
  readonly code: string | undefined;
  constructor(cause: { message: string; code?: string }) {
    super(`Failed to read universe version: ${cause.message}`);
    this.name = 'UniverseVersionReadError';
    this.code = cause.code;
  }
}

/**
 * The single loader for callers that already hold a client: reads one exact
 * version through `toUniverseVersion`, so the entity schema always carries the
 * base character fields (profile-character-library D3). Returns null when the
 * version does not exist. Other modules must use this instead of selecting
 * `entity_schema` themselves (enforced by a source-scan test).
 */
export async function loadMergedUniverseVersion(
  client: ReturnType<typeof createServiceRoleClient>,
  universeId: string,
  version: number,
): Promise<UniverseVersion | null> {
  const { data, error } = await client
    .from('universe_versions')
    .select(UNIVERSE_VERSION_COLUMNS)
    .eq('universe_id', universeId)
    .eq('version', version)
    .maybeSingle();

  if (error !== null) {
    throw new UniverseVersionReadError(error);
  }

  return data === null ? null : toUniverseVersion(data);
}
