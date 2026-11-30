import 'server-only';

/**
 * Configured campaign write path. It consumes only a prepared plan: the plan's
 * public sink fields, its private documents, its chapters and its universe
 * options. It never reads the campaign folder and never sees raw selected text.
 * The legacy `importCampaign` is a separate path and is not changed.
 */

import { createServiceRoleClient } from '@/lib/supabase/server';
import { createUniverse } from '@/lib/engine/universes';
import { DEFAULT_CONTEXT_POLICY } from '@/lib/memory/schemas';
import { createUsageRecorder } from '@/lib/ai/usage';
import { createBudgetGuard } from '@/lib/ai/spend';
import { getStory } from '@/lib/engine/stories';
import { createEntity } from '@/lib/engine/entities';
import { buildEntityDataValidator } from '@/lib/engine/schema';
import { withBaseFields } from '@/lib/engine/base-fields';
import type { EntityData } from '@/lib/engine/context';
import { assertUnusedCampaignTarget, entityBlockToData, pinStoryToUniverse, type CampaignImportProgress } from './campaign-importer';
import { syncCampaignSupplementalContent } from './campaign-supplemental';
import { buildCampaignCanonBible } from './universe-builder';
import type { PreparedCampaignImport } from './campaign-plan-types';

export interface ConfiguredImportCounts {
  referenceEntities: number;
  sheetEntities: number;
  /** One row per created entity, written by the create_entity_with_history RPC; not re-read from the database. */
  historyRows: number;
  chapters: number;
  /** Always 0: configured chapters are never replayed. */
  replayDiffs: 0;
  archiveDocuments: number;
  images: number;
  privateDocuments: number;
  privatePieces: number;
}

export interface ConfiguredImportResult {
  storyId: string;
  universeId: string;
  universeVersion: number;
  entityIds: Record<string, string>;
  counts: ConfiguredImportCounts;
}

export class ConfiguredPlanRequiredError extends Error {
  constructor() {
    super('The configured importer requires a configured plan with a sink plan.');
    this.name = 'ConfiguredPlanRequiredError';
  }
}

/** The private canon shape handed to createUniverse: verbatim pieces grouped by source path, in order. */
export function buildPrivateCanonBible(
  documents: readonly { sourcePath: string; section: string; ordinal: number; markdown: string }[],
): Record<string, unknown> {
  const sourcePieces: Record<string, { section: string; ordinal: number; markdown: string }[]> = {};
  for (const piece of documents) {
    (sourcePieces[piece.sourcePath] ??= []).push({ section: piece.section, ordinal: piece.ordinal, markdown: piece.markdown });
  }
  return { source_pieces: sourcePieces };
}

export async function importConfiguredCampaign(
  ownerId: string,
  targetStoryId: string,
  plan: PreparedCampaignImport,
  onProgress?: (progress: CampaignImportProgress) => void,
): Promise<ConfiguredImportResult> {
  const sinks = plan.configuredSinks;
  if (plan.mode !== 'configured' || sinks === undefined || plan.universeOptions === null) throw new ConfiguredPlanRequiredError();
  const options = plan.universeOptions;
  // Merge the base character fields first, so entity data is validated against
  // the same schema createUniverse will store (profile-character-library D3).
  const entitySchema = withBaseFields(options.entitySchema).schema;

  // Validate every entity before any target check, model call or write.
  onProgress?.({ phase: 'entity validation' });
  const entries = [
    ...sinks.entities.map((block) => ({ name: block.name, type: block.type as string, sourcePath: block.sourcePath, data: entityBlockToData(block, block.type) })),
    ...sinks.sheetEntities.map((sheet) => ({ name: sheet.name, type: sheet.type, sourcePath: sheet.sourcePath, data: sheet.data as EntityData })),
  ];
  for (const entry of entries) {
    let valid = false;
    try { valid = buildEntityDataValidator(entitySchema, entry.type).safeParse(entry.data).success; } catch { valid = false; }
    if (!valid) {
      throw new Error(`Invalid entity ${entry.name} (${entry.sourcePath}) of type ${entry.type}: it does not match the configured schema.`);
    }
  }

  onProgress?.({ phase: 'target eligibility' });
  await assertUnusedCampaignTarget(ownerId, targetStoryId);
  const story = await getStory(targetStoryId, ownerId);

  const privateDocuments = sinks.partition.privateDocuments;
  onProgress?.({ phase: 'universe creation' });
  const universeVersion = await createUniverse(ownerId, {
    ...options,
    entitySchema,
    canonBible: buildCampaignCanonBible(sinks.publicCanonSources),
    ...(privateDocuments.length > 0 ? { privateCanonBible: buildPrivateCanonBible(privateDocuments) } : {}),
    validationRules: sinks.rules as unknown as Record<string, unknown>[],
    contextPolicy: { ...DEFAULT_CONTEXT_POLICY, canon_compression: 'summary' },
  },createUsageRecorder(targetStoryId, ownerId), createBudgetGuard(targetStoryId, ownerId), story.modelConfig);

  const universeId = universeVersion.universeId;
  const version = universeVersion.version;
  const ids = { universeId, universeVersion: version };
  onProgress?.({ phase: 'target eligibility before pin', ...ids });
  await assertUnusedCampaignTarget(ownerId, targetStoryId);
  onProgress?.({ phase: 'pin', ...ids });
  await pinStoryToUniverse(targetStoryId, ownerId, universeId, version);

  onProgress?.({ phase: 'entities', ...ids });
  const entityIds: Record<string, string> = {};
  for (const entry of entries) {
    const entity = await createEntity(targetStoryId, ownerId, { type: entry.type, name: entry.name, data: entry.data, controlledBy: null });
    entityIds[entry.name] = entity.id;
  }

  onProgress?.({ phase: 'chapters', ...ids });
  const supabase = createServiceRoleClient();
  const ordered = [...plan.chapters.chapters].sort((a, b) => a.number - b.number);
  let highestTurn = story.currentTurn ?? 0;
  for (const chapter of ordered) {
    highestTurn = Math.max(highestTurn, chapter.number);
    const { error: turnError } = await supabase.from('stories').update({ current_turn: highestTurn }).eq('id', targetStoryId);
    if (turnError !== null) throw new Error(`Failed to advance imported turn counter: ${turnError.message}`);
    const { data: inserted, error: chapterError } = await supabase.from('chapters')
      .insert({ story_id: targetStoryId, turn_number: chapter.number, turn_mode: 'freeform', prose: chapter.body })
      .select('id').single();
    if (chapterError !== null || inserted === null) {
      throw new Error(`Failed to backfill chapter ${chapter.number}: ${chapterError?.message ?? 'no row returned'}`);
    }
    const { error: extractionError } = await supabase.from('chapters')
      .update({ extraction_status: 'complete' }).eq('id', (inserted as { id: string }).id);
    if (extractionError !== null) throw new Error(`Failed to complete imported chapter ${chapter.number}: ${extractionError.message}`);
  }

  onProgress?.({ phase: 'archive and images', ...ids });
  const supplemental = await syncCampaignSupplementalContent(ownerId, targetStoryId, {
    sourceDocuments: sinks.archiveSources,
    imageAssets: plan.contents.imageAssets ?? [],
    entityIds,
  }, { verbatimDocuments: true });

  return {
    storyId: targetStoryId,
    universeId,
    universeVersion: version,
    entityIds,
    counts: {
      referenceEntities: sinks.entities.length,
      sheetEntities: sinks.sheetEntities.length,
      historyRows: entries.length,
      chapters: ordered.length,
      replayDiffs: 0,
      archiveDocuments: supplemental.sourceDocumentsSynced,
      images: supplemental.imageAssetsSynced,
      privateDocuments: new Set(privateDocuments.map((piece) => piece.sourcePath)).size,
      privatePieces: privateDocuments.length,
    },
  };
}
