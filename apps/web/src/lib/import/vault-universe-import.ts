import 'server-only';

/**
 * Universe-only write path for a vault import. Calls `createUniverse` and
 * nothing else: no story, entity, chapter or entity_history row is written.
 * `createUniverse` runs canon compression (model calls); the usage recorder and
 * budget guard are bound to the owner with no story (same as research publish).
 */
import { createUniverse, getLatestUniverseVersion, type UniverseVersionInput } from '@/lib/engine/universes';
import { createUsageRecorder } from '@/lib/ai/usage';
import { createBudgetGuard } from '@/lib/ai/spend';
import { localModelConfig, type ModelConfig } from '@/lib/ai/roles';
import { DEFAULT_CONTEXT_POLICY } from '@/lib/memory/schemas';
import { buildNarutoLarpEntitySchema, buildNarutoLarpProgressionConfig, NARUTOLARP_PROGRESSION_MODEL } from './universe-builder';
import type { VaultScan } from './vault-universe';

export interface VaultUniverseWriteOptions {
  ownerId: string;
  name: string;
  schemaFromUniverse?: string;
  modelPreset?: 'local' | 'hosted';
}

export async function buildVaultUniverseInput(scan: VaultScan, options: VaultUniverseWriteOptions): Promise<UniverseVersionInput> {
  if (Object.keys(scan.canonBible).length === 0) throw new Error('No public canon found in the included notes.');
  const base: UniverseVersionInput = {
    name: options.name,
    entitySchema: buildNarutoLarpEntitySchema(),
    progressionModel: NARUTOLARP_PROGRESSION_MODEL,
    progressionConfig: buildNarutoLarpProgressionConfig(),
    contextPolicy: { ...DEFAULT_CONTEXT_POLICY, canon_compression: 'rules_only' },
  };
  if (options.schemaFromUniverse !== undefined) {
    const source = await getLatestUniverseVersion(options.schemaFromUniverse);
    base.entitySchema = source.entitySchema;
    base.progressionModel = source.progressionModel;
    base.progressionConfig = source.progressionConfig;
    base.resolutionModel = source.resolutionModel;
    base.resolutionConfig = source.resolutionConfig;
    base.contextPolicy = source.contextPolicy;
  }
  return {
    ...base,
    canonBible: { source_notes: scan.canonBible },
    ...(Object.keys(scan.privateCanon).length > 0 ? { privateCanonBible: { source_documents: scan.privateCanon } } : {}),
  };
}

export interface VaultUniverseImportResult {
  universeId: string;
  version: number;
  /** Whether each public compressed canon variant came back non-null. */
  compression: { summary: boolean; rules: boolean };
}

export async function importVaultUniverse(scan: VaultScan, options: VaultUniverseWriteOptions): Promise<VaultUniverseImportResult> {
  const input = await buildVaultUniverseInput(scan, options);
  const modelConfig: ModelConfig | null = options.modelPreset === 'local' ? localModelConfig() : null;
  const created = await createUniverse(
    options.ownerId,
    input,
    createUsageRecorder(null, options.ownerId),
    createBudgetGuard(null, options.ownerId),
    modelConfig,
  );
  return {
    universeId: created.universeId,
    version: created.version,
    compression: { summary: created.canonBibleSummary != null, rules: created.canonBibleRulesOnly != null },
  };
}
