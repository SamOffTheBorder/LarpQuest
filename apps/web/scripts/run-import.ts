/**
 * CLI entry point for the campaign importer's real write path (task 6.1).
 *
 * Run with: `npx tsx --require ./scripts/server-only-shim.cjs scripts/run-import.ts <owner-user-id> [campaign-folder]`
 * (from `apps/web`; `<campaign-folder>` defaults to `../../NarutoLarp`).
 *
 * Unlike `dry-run-import.ts`, this creates a real story (owned by
 * `<owner-user-id>`) and then writes a universe, entities, chapters, and
 * entity_history into it via `importCampaign` — meant to run against a
 * local Supabase stack, never a hosted one, for exactly this one-time
 * backfill.
 */

import { join, resolve } from 'node:path';
import { createStory } from '../src/lib/engine/stories';
import { importCampaign } from '../src/lib/import/campaign-importer';
import { readCampaignFolder } from '../src/lib/import/campaign-folder';

async function main(): Promise<void> {
  const ownerId = process.argv[2];
  if (ownerId === undefined) {
    console.error('Usage: npx tsx scripts/run-import.ts <owner-user-id> [campaign-folder]');
    process.exitCode = 1;
    return;
  }

  const campaignFolder = resolve(process.argv[3] ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));
  const contents = readCampaignFolder(campaignFolder);

  const story = await createStory(ownerId, {
    title: 'NarutoLarp',
    contentRating: 'mature',
    universeId: null,
    chapterFormat: 'campaign',
    useLocalModelPreset: true,
  });

  console.log(`Created story ${story.id} ("${story.title}") owned by ${ownerId}.`);

  const result = await importCampaign(ownerId, story.id, contents);

  console.log(`Universe ${result.universeId} v${result.universeVersion}`);
  console.log(`Entities: ${Object.keys(result.entityIds).length}`);
  for (const [name, id] of Object.entries(result.entityIds)) {
    console.log(`  ${name} -> ${id}`);
  }
  console.log(`Chapters created: ${result.chaptersCreated}`);
  console.log(`Diffs applied: ${result.diffsApplied}`);
  console.log(`Source documents preserved: ${result.sourceDocumentsSynced}`);
  console.log(`Image assets uploaded: ${result.imageAssetsSynced}`);
  console.log(`Conflicts: ${result.conflicts.length}`);
  for (const conflict of result.conflicts) {
    console.log(
      `  [ch. ${conflict.chapterNumber}] ${conflict.characterName}.${conflict.field}: expected ${JSON.stringify(conflict.expected)}, actual ${JSON.stringify(conflict.actual)}`,
    );
  }
  console.log(`\nStory id: ${story.id}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
