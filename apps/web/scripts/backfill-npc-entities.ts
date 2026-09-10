/**
 * Additive repair for stories imported before NPC/faction/location extraction.
 * Run from apps/web with:
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/backfill-npc-entities.ts <owner-user-id> <story-id> [campaign-folder]
 *
 * This never changes chapters or existing history rows. It creates missing
 * source entities and appends only newly-resolvable STATUS diffs.
 */
import { join, resolve } from 'node:path';
import { readCampaignFolder } from '../src/lib/import/campaign-folder';
import { extractEntityBlocks, normalizeEntityName } from '../src/lib/import/entity-block-parser';
import { buildChapterDiffs, entityBlockToData, entityTypeForSource, type ReplayState } from '../src/lib/import/campaign-importer';
import { parseChapterTranscript } from '../src/lib/import/chapter-parser';
import { createEntity, listEntities } from '../src/lib/engine/entities';
import { getStory } from '../src/lib/engine/stories';
import { getUniverseVersion } from '../src/lib/engine/universes';
import { applyDiffs } from '../src/lib/engine/diff';
import { createServiceRoleClient } from '../src/lib/supabase/server';
import { toJson } from '../src/lib/supabase/json';

async function main(): Promise<void> {
  const [ownerId, storyId] = process.argv.slice(2);
  if (ownerId === undefined || storyId === undefined) {
    console.error('Usage: backfill-npc-entities.ts <owner-user-id> <story-id> [campaign-folder]');
    process.exitCode = 1;
    return;
  }
  const folder = resolve(process.argv[4] ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));
  const contents = readCampaignFolder(folder);
  const story = await getStory(storyId, ownerId);
  if (story.universeId === null || story.universeVersion === null) throw new Error('Story has no pinned universe version.');
  const version = await getUniverseVersion(story.universeId, story.universeVersion);
  const existing = await listEntities(storyId, ownerId);
  const existingNames = new Set(existing.map((entity) => normalizeEntityName(entity.name)));
  const state: ReplayState = { dataByEntityId: new Map(), entityIdByName: new Map() };
  const newNames: string[] = [];
  for (const entity of existing) {
    state.dataByEntityId.set(entity.id, entity.data);
  }

  const blocks = Object.entries(contents.entitySources).flatMap(([path, markdown]) => extractEntityBlocks(markdown, path).entities);
  for (const block of blocks) {
    const key = normalizeEntityName(block.name);
    if (existingNames.has(key)) continue;
    const type = entityTypeForSource(block.sourcePath);
    if (version.entitySchema.entity_types[type] === undefined) {
      console.log(`Skipped ${block.name} (${type}): publish a new universe version with the ${type} type via universe-versioning, then re-run.`);
      continue;
    }
    const entity = await createEntity(storyId, ownerId, { type, name: block.name, data: entityBlockToData(block, type), controlledBy: null });
    state.dataByEntityId.set(entity.id, entity.data);
    state.entityIdByName.set(entity.name, entity.id);
    existingNames.add(key);
    newNames.push(entity.name);
  }
  if (newNames.length === 0) {
    console.log('No new entities; no STATUS history appended.');
    return;
  }

  const parsed = parseChapterTranscript(contents.transcript);
  const chapters = await createServiceRoleClient().from('chapters').select('id, turn_number').eq('story_id', storyId).order('turn_number', { ascending: true });
  if (chapters.error !== null) throw new Error(`Failed to read chapters: ${chapters.error.message}`);
  const byNumber = new Map(parsed.chapters.map((chapter) => [chapter.number, chapter]));
  for (const row of chapters.data as { id: string; turn_number: number }[]) {
    const chapter = byNumber.get(row.turn_number);
    if (chapter === undefined) continue;
    const { diffs } = buildChapterDiffs(chapter, state, newNames);
    const result = applyDiffs(state.dataByEntityId, diffs);
    for (const applied of result.applied) {
      const next = result.updated.get(applied.diff.entity_id);
      if (next === undefined) continue;
      const { error } = await createServiceRoleClient().rpc('apply_entity_update', {
        p_entity_id: applied.diff.entity_id, p_data: toJson(next), p_diff: toJson(applied.diff), p_applied_by: ownerId, p_chapter_id: row.id, p_is_reversal: false,
      });
      if (error !== null) throw new Error(`Failed to replay chapter ${row.turn_number}: ${error.message}`);
      state.dataByEntityId.set(applied.diff.entity_id, next);
    }
  }
  console.log(`Created ${newNames.length} entities and replayed STATUS diffs for them.`);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
