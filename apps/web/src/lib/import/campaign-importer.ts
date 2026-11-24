import 'server-only';

/**
 * Campaign importer — the write path (campaign-import capability, design
 * D3/D6, spec requirements "Owner-only invocation", "Universe and version
 * created from campaign rules", "Entities seeded from character sheets",
 * "Chapters backfilled in chronological order", "Entity history replayed
 * chronologically", "Import is repeatable without duplicating a prior run").
 *
 * Takes already-parsed data (from `chapter-parser.ts`, `entity-sheet-
 * parser.ts`, `universe-builder.ts`) and already-read file contents — no
 * filesystem access happens in this module itself, matching every other
 * parser in this capability. The one thing this module does that the dry
 * run (`dry-run-report.ts`) never does is write: it creates a universe,
 * a story, entities, chapters, and entity_history rows, entirely through
 * the same server-side engine functions and database functions any other
 * write path in this codebase uses (`createUniverse`, `createStory`,
 * `createEntity`, `apply_entity_update`, direct `chapters` inserts) — no
 * new RLS policy, no new table, no bypass of `entity-state`'s stale-diff
 * rule (design D6).
 */

import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';
import { isOwner } from '@/lib/engine/membership';
import { createUniverse } from '@/lib/engine/universes';
import { createUsageRecorder } from '@/lib/ai/usage';
import { createBudgetGuard } from '@/lib/ai/spend';
import { getStory } from '@/lib/engine/stories';
import { setChapterFormat } from '@/lib/engine/mode-switching';
import { createEntity, type Entity } from '@/lib/engine/entities';
import { applyDiffs, type Diff } from '@/lib/engine/diff';
import type { EntityData } from '@/lib/engine/context';
import { parseChapterTranscript, type ParsedChapter, type StatusRow } from './chapter-parser';
import { parseCharacterSheet, toEntityData, type ParsedCharacterSheet } from './entity-sheet-parser';
import {
  buildNarutoLarpEntitySchema,
  buildNarutoLarpProgressionConfig,
  buildCampaignCanonBible,
  buildCampaignValidationRules,
  NARUTOLARP_PROGRESSION_MODEL,
} from './universe-builder';
import { mapStatusRowToFieldUpdates } from './status-row-mapper';
import { DEFAULT_CONTEXT_POLICY } from '@/lib/memory/schemas';
import type { CampaignImageAsset } from './campaign-folder';
import { syncCampaignSupplementalContent } from './campaign-supplemental';
import { entityTypeForSource, extractEntityBlocks, mergeEntityBlocks, normalizeEntityName, type ParsedEntityBlock } from './entity-block-parser';
export { ENTITY_TYPE_BY_SOURCE_DIR, entityTypeForSource } from './entity-block-parser';
import { buildEntityDataValidator } from '@/lib/engine/schema';

export class NotOwnerError extends Error {
  constructor(readonly storyId: string) {
    super(`User is not the owner of story ${storyId} — the campaign importer requires owner access.`);
    this.name = 'NotOwnerError';
  }
}

export class AlreadyImportedError extends Error {
  constructor(readonly storyId: string) {
    super(`Story ${storyId} already has chapters — re-import into an already-imported story is rejected.`);
    this.name = 'AlreadyImportedError';
  }
}

export class MissingCampaignRulesError extends Error {
  constructor() {
    super('Campaign import requires Markdown rule sources under rules/.');
    this.name = 'MissingCampaignRulesError';
  }
}

/** Repeat before pinning; these separate reads do not provide transactional exclusion. */
export async function assertUnusedCampaignTarget(ownerId: string, storyId: string): Promise<void> {
  if (!(await isOwner(storyId, ownerId))) throw new NotOwnerError(storyId);
  const db = createServiceRoleClient();
  const { data, error } = await db.from('stories').select('owner_id,universe_id,universe_first_pinned_at,current_turn').eq('id', storyId).maybeSingle();
  if (error || !data) throw new Error('Failed to check target story.');
  if (data.owner_id !== ownerId) throw new NotOwnerError(storyId);
  if (data.universe_id != null) throw new Error('Target story already has a universe pin (first_universe_pin_refused).');
  if (data.universe_first_pinned_at != null) throw new Error('Target story was previously pinned.');
  if (data.current_turn != null && data.current_turn !== 0) throw new Error('Target story has a nonzero current_turn.');
  for (const table of ['chapters', 'entities', 'turns'] as const) {
    const result = await db.from(table).select('id').eq('story_id', storyId).limit(1);
    if (result.error || result.data === null) throw new Error(`Failed to check target ${table}.`);
    if (result.data.length) {
      if (table === 'chapters') throw new AlreadyImportedError(storyId);
      throw new Error(`Target story already has ${table}.`);
    }
  }
}

export interface ImportConflict {
  chapterNumber: number;
  characterName: string;
  field: string;
  expected: unknown;
  actual: unknown;
}

export interface ImportResult {
  storyId: string;
  universeId: string;
  universeVersion: number;
  entityIds: Record<string, string>;
  entitiesCreated: number;
  chaptersCreated: number;
  diffsApplied: number;
  conflicts: ImportConflict[];
  sourceDocumentsSynced: number;
  imageAssetsSynced: number;
}

export interface CampaignImportProgress {
  phase: string;
  universeId?: string;
  universeVersion?: number;
}

export interface CampaignFolderContents {
  transcript: string;
  /** Character-sheet file contents, keyed by file name (e.g. `"sammy.md"`); `_TEMPLATE.md` excluded by the caller. */
  characterSheets: Record<string, string>;
  /** Named NPC, faction, and location source files keyed by campaign-relative path. */
  entitySources?: Record<string, string>;
  /** Already-read Markdown files beneath `rules/`, keyed by normalized relative path. */
  rulesFiles?: Record<string, string>;
  /** Optional root canon-exceptions.md; these are campaign rules, not suppression overrides. */
  canonExceptions?: string;
  /** Every original Markdown document, keyed by campaign-root-relative path. */
  sourceDocuments?: Record<string, string>;
  /** Original image assets, preserved in private StoryForge storage. */
  imageAssets?: readonly CampaignImageAsset[];
}

/**
 * Resolves a STATUS row's `character` cell to the entity it names.
 *
 * **Real finding, confirmed across all 46 real chapters**: STATUS tables
 * name the same character two different ways depending on chapter —
 * chapters 14-34 use first-name-only ("Sammy", "Gino", "Noah", "David");
 * chapter 35 onward uses "Gino Uzumaki" specifically (coinciding with his
 * defection/Akatsuki arc) while the other three stay first-name-only
 * through chapter 46. A row name is matched against an entity sheet's full
 * name (`sheet.name`, e.g. "Sammy Uchiha") either exactly or as a
 * whitespace-bounded prefix (the sheet name starts with the row name
 * followed by a space or end-of-string) — this also correctly matches
 * Tamarii, whose sheet has no surname at all ("Tamarii" against "Tamarii").
 */
export function resolveCharacterName(rowCharacterName: string, entityNames: readonly string[]): string | null {
  const trimmedRow = rowCharacterName.trim();

  const exact = entityNames.find((name) => name === trimmedRow);
  if (exact !== undefined) {
    return exact;
  }

  const prefixMatch = entityNames.find(
    (name) => name === trimmedRow || name.startsWith(`${trimmedRow} `),
  );
  return prefixMatch ?? null;
}

export interface ReplayState {
  /** Entity id -> current entity data, updated as chapters replay — keyed by id to match `applyDiffs`' own map contract directly. */
  dataByEntityId: Map<string, EntityData>;
  /** Sheet name -> entity id, for resolving a STATUS row's character name. */
  entityIdByName: Map<string, string>;
}

/** Builds the diffs implied by one chapter's STATUS rows against `state`'s current data — `from` is always the entity's live current value, never guessed (design D3). */
export function buildChapterDiffs(
  chapter: ParsedChapter,
  state: ReplayState,
  entityNames: readonly string[],
): { diffs: Diff[]; unresolvedRows: StatusRow[] } {
  const diffs: Diff[] = [];
  const unresolvedRows: StatusRow[] = [];

  for (const row of chapter.statusRows) {
    const resolvedName = resolveCharacterName(row.character, entityNames);

    if (resolvedName === null) {
      unresolvedRows.push(row);
      continue;
    }

    const entityId = state.entityIdByName.get(resolvedName);
    const currentData = entityId !== undefined ? state.dataByEntityId.get(entityId) : undefined;
    if (entityId === undefined || currentData === undefined) {
      unresolvedRows.push(row);
      continue;
    }

    for (const update of mapStatusRowToFieldUpdates(row)) {
      diffs.push({
        entity_id: entityId,
        field: update.field,
        from: currentData[update.field] ?? null,
        to: update.to,
        evidence: `Imported from OGFile.md chapter ${chapter.number}.`,
      });
    }
  }

  return { diffs, unresolvedRows };
}

export function entityBlockToData(block: ParsedEntityBlock, type: 'character' | 'faction' | 'location'): EntityData {
  const data: EntityData = { description: block.description };
  if (type === 'character' && block.identity !== undefined) {
    data.identity = Object.entries(block.identity).map(([key, value]) => `${key}: ${value}`).join('\n');
    for (const [key, target] of [['rank', 'rank'], ['age', 'age']] as const) {
      if (block.identity[key] !== undefined) data[target] = block.identity[key];
    }
  }
  return data;
}

/**
 * Runs the full campaign import against already-parsed content, writing a
 * new universe, story, entities, chapters, and entity_history.
 *
 * **Owner-only** (spec requirement): the caller must already own
 * `targetStoryId` — this never creates the story itself, so ownership is
 * established by whatever created that (empty) story, exactly as any other
 * owner-gated write in this codebase already works (`isOwner`).
 *
 * **Duplicate-import guard** (spec requirement "Re-import against an
 * already-imported story is rejected"): rejects outright if the target
 * story already has any `chapters` rows — this importer only ever writes
 * into a fresh, empty story; running it again against a *new* story is
 * unaffected and produces an independent universe/entities/chapters set.
 */
export async function importCampaign(
  ownerId: string,
  targetStoryId: string,
  contents: CampaignFolderContents,
  onProgress?: (progress: CampaignImportProgress) => void,
): Promise<ImportResult> {
  onProgress?.({ phase: 'target eligibility' });
  await assertUnusedCampaignTarget(ownerId, targetStoryId);
  const supabase = createServiceRoleClient();

  // 1. Universe + version (spec: "Universe and version created from campaign rules").
  const rulesFiles = contents.rulesFiles ?? {};
  if (Object.values(rulesFiles).every((content) => content.trim().length === 0)) {
    throw new MissingCampaignRulesError();
  }
  const canonExceptions = contents.canonExceptions ?? contents.sourceDocuments?.['canon-exceptions.md'];
  const canonBible = buildCampaignCanonBible({ ...rulesFiles, ...(canonExceptions ? { 'canon-exceptions.md': canonExceptions } : {}) });
  const validationRules = buildCampaignValidationRules(rulesFiles, canonExceptions);
  const story = await getStory(targetStoryId, ownerId);
  onProgress?.({ phase: 'universe creation' });
  const universeVersion = await createUniverse(ownerId, {
    name: 'NarutoLarp',
    entitySchema: buildNarutoLarpEntitySchema(),
    progressionModel: NARUTOLARP_PROGRESSION_MODEL,
    progressionConfig: buildNarutoLarpProgressionConfig(),
    canonBible,
    ...(canonExceptions ? { privateCanonBible: { source_documents: { 'canon-exceptions.md': canonExceptions } } } : {}),
    validationRules,
    contextPolicy: { ...DEFAULT_CONTEXT_POLICY, canon_compression: 'rules_only' },
  }, createUsageRecorder(targetStoryId, ownerId), createBudgetGuard(targetStoryId, ownerId), story.modelConfig);

  onProgress?.({ phase: 'target eligibility before pin', universeId: universeVersion.universeId, universeVersion: universeVersion.version });
  await assertUnusedCampaignTarget(ownerId, targetStoryId);
  onProgress?.({ phase: 'pin', universeId: universeVersion.universeId, universeVersion: universeVersion.version });
  await pinStoryToUniverse(targetStoryId, ownerId, universeVersion.universeId, universeVersion.version);
  await setChapterFormat(targetStoryId, ownerId, 'campaign');

  // 2. Parse and seed entities from character sheets (spec: "Entities seeded from character sheets").
  onProgress?.({ phase: 'entities', universeId: universeVersion.universeId, universeVersion: universeVersion.version });
  const sheets: ParsedCharacterSheet[] = [];
  for (const markdown of Object.values(contents.characterSheets)) {
    const { sheet } = parseCharacterSheet(markdown);
    if (sheet !== null) {
      sheets.push(sheet);
    }
  }

  const state: ReplayState = { dataByEntityId: new Map(), entityIdByName: new Map() };
  const entityIds: Record<string, string> = {};
  let entitiesCreated = 0;

  for (const sheet of sheets) {
    const data = toEntityData(sheet);
    const entity: Entity = await createEntity(targetStoryId, ownerId, {
      type: 'character',
      name: sheet.name,
      data,
      controlledBy: null,
    });
    entitiesCreated += 1;
    state.dataByEntityId.set(entity.id, entity.data);
    state.entityIdByName.set(sheet.name, entity.id);
    entityIds[sheet.name] = entity.id;
  }

  const entitySources = contents.entitySources ?? {};
  const parsedBlocks = Object.entries(entitySources)
    .sort(([left], [right]) => left.localeCompare(right))
    .flatMap(([path, markdown]) => extractEntityBlocks(markdown, path).entities);
  for (const block of mergeEntityBlocks(parsedBlocks).entities) {
    const key = normalizeEntityName(block.name);
    if ([...state.entityIdByName.keys()].some((name) => normalizeEntityName(name) === key)) continue;
    const type = block.type ?? entityTypeForSource(block.sourcePath);
    const data = entityBlockToData(block, type);
    const validation = buildEntityDataValidator(buildNarutoLarpEntitySchema(), type).safeParse(data);
    if (!validation.success) {
      throw new Error(`Unparseable entity block ${block.name} (${block.sourcePath}): ${validation.error.message}`);
    }
    const entity = await createEntity(targetStoryId, ownerId, {
      type,
      name: block.name,
      data,
      controlledBy: null,
    });
    entitiesCreated += 1;
    state.dataByEntityId.set(entity.id, entity.data);
    state.entityIdByName.set(block.name, entity.id);
    entityIds[block.name] = entity.id;
  }

  const entityNames = [...state.entityIdByName.keys()];

  // 3. Parse chapters, replay diffs chronologically (spec: "Entity history
  // replayed chronologically, not bulk-loaded"), backfill chapters rows
  // (spec: "Chapters backfilled in chronological order").
  const { chapters } = parseChapterTranscript(contents.transcript);
  onProgress?.({ phase: 'chapters and replay', universeId: universeVersion.universeId, universeVersion: universeVersion.version });
  const orderedChapters = [...chapters].sort((a, b) => a.number - b.number);

  let diffsApplied = 0;
  const conflicts: ImportConflict[] = [];
  let highestImportedTurn = story.currentTurn ?? 0;

  for (const chapter of orderedChapters) {
    // The chapter row is created BEFORE its diffs are applied — not just as
    // spec-ordering ("Chapters backfilled in chronological order"), but so
    // `apply_entity_update`'s `p_chapter_id` can reference a real row.
    // **Real finding, caught by task 6.3's own cross-check against
    // `entity-history.md`**: an earlier version of this loop applied diffs
    // first and inserted the chapter row after, passing no `p_chapter_id`
    // at all — every imported `entity_history` row ended up with a null
    // `chapter_id`, which is valid (the column is nullable) but makes the
    // ledger far less useful than a live-generated diff's, which always
    // carries one. Reordering costs nothing: the chapter's `prose` needs no
    // diff-application result to be written.
    // Direct backfill bypasses publication RPC bookkeeping. Cover the intended
    // number before insertion, even if insertion or replay fails, so a new turn cannot collide with it.
    highestImportedTurn = Math.max(highestImportedTurn, chapter.number);
    const { error: turnError } = await supabase.from('stories')
      .update({ current_turn: highestImportedTurn }).eq('id', targetStoryId);
    if (turnError !== null) throw new Error(`Failed to advance imported turn counter: ${turnError.message}`);

    const { data: insertedChapter, error: chapterError } = await supabase
      .from('chapters')
      .insert({
        story_id: targetStoryId,
        turn_number: chapter.number,
        turn_mode: 'freeform',
        prose: chapter.body,
      })
      .select('id')
      .single();

    if (chapterError !== null || insertedChapter === null) {
      throw new Error(`Failed to backfill chapter ${chapter.number}: ${chapterError?.message ?? 'no row returned'}`);
    }

    const { diffs } = buildChapterDiffs(chapter, state, entityNames);

    if (diffs.length > 0) {
      const result = applyDiffs(state.dataByEntityId, diffs);

      for (const applied of result.applied) {
        const nextData = result.updated.get(applied.diff.entity_id);
        if (nextData === undefined) {
          continue;
        }

        const { error } = await supabase.rpc('apply_entity_update', {
          p_entity_id: applied.diff.entity_id,
          p_data: toJson(nextData),
          p_diff: toJson(applied.diff),
          p_applied_by: ownerId,
          p_chapter_id: (insertedChapter as { id: string }).id,
          p_is_reversal: false,
        });

        if (error !== null) {
          throw new Error(`Failed to apply imported diff: ${error.message}`);
        }

        state.dataByEntityId.set(applied.diff.entity_id, nextData);
        diffsApplied += 1;
      }

      // A stale-diff rejection reflects an inconsistency already present in
      // the source material (spec: "Inconsistent source data surfaces as a
      // conflict, not a silent overwrite") — recorded for owner review, the
      // replay continues rather than aborting the whole import.
      for (const rejected of result.rejected) {
        if (rejected.reason === 'stale_value') {
          const characterName =
            [...state.entityIdByName.entries()].find(([, id]) => id === rejected.diff.entity_id)?.[0] ?? 'unknown';
          conflicts.push({
            chapterNumber: chapter.number,
            characterName,
            field: rejected.diff.field,
            expected: rejected.diff.from,
            actual: rejected.actual,
          });
        }
      }
    }

    // The deterministic replay already performed extraction. Memory remains
    // untouched: scheduling it could trigger paid embeddings in local mode.
    const { error: extractionError } = await supabase.from('chapters')
      .update({ extraction_status: 'complete' }).eq('id', insertedChapter.id);
    if (extractionError !== null) throw new Error(`Failed to complete imported chapter ${chapter.number}: ${extractionError.message}`);
  }

  // Preserve the filtered campaign material after normalized content is in place.
  // This happens last so a failed parse/import cannot leave a partial archive
  // presented as a complete migration. Re-running it is safe and upserts all
  // rows/objects for a completed campaign.
  onProgress?.({ phase: 'supplemental content', universeId: universeVersion.universeId, universeVersion: universeVersion.version });
  const supplemental = await syncCampaignSupplementalContent(ownerId, targetStoryId, {
    sourceDocuments: contents.sourceDocuments ?? {},
    imageAssets: contents.imageAssets ?? [],
    entityIds,
  });

  return {
    storyId: targetStoryId,
    universeId: universeVersion.universeId,
    universeVersion: universeVersion.version,
    entityIds,
    entitiesCreated,
    chaptersCreated: orderedChapters.length,
    diffsApplied,
    conflicts,
    ...supplemental,
  };
}

export async function pinStoryToUniverse(storyId: string, ownerId: string, universeId: string, universeVersion: number): Promise<void> {
  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc('pin_first_universe_for_story', {
    p_story_id: storyId, p_owner_id: ownerId,
    p_universe_id: universeId, p_version: universeVersion,
  });

  if (error !== null) {
    throw new Error(`Failed to pin story to imported universe: ${error.message}`);
  }
}
