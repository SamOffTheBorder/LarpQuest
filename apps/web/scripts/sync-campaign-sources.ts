/**
 * Add/update raw source material and portraits on an existing imported story.
 *
 * Run from apps/web:
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/sync-campaign-sources.ts <owner-user-id> <story-id> [campaign-folder]
 */

import { join, resolve } from 'node:path';
import { listEntities } from '../src/lib/engine/entities';
import { readCampaignFolder } from '../src/lib/import/campaign-folder';
import { syncCampaignSupplementalContent } from '../src/lib/import/campaign-supplemental';

async function main(): Promise<void> {
  const [ownerId, storyId] = process.argv.slice(2);
  if (ownerId === undefined || storyId === undefined) {
    console.error('Usage: npx tsx scripts/sync-campaign-sources.ts <owner-user-id> <story-id> [campaign-folder]');
    process.exitCode = 1;
    return;
  }

  const campaignFolder = resolve(process.argv[4] ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));
  const contents = readCampaignFolder(campaignFolder);
  const entities = await listEntities(storyId, ownerId);
  const entityIds = Object.fromEntries(entities.map((entity) => [entity.name, entity.id]));
  const result = await syncCampaignSupplementalContent(ownerId, storyId, { ...contents, entityIds });

  console.log(`Source documents preserved: ${result.sourceDocumentsSynced}`);
  console.log(`Image assets uploaded: ${result.imageAssetsSynced}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
