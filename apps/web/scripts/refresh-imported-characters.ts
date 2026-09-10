/**
 * Backfill the expanded character-sheet fields onto an existing imported
 * story. New imports get these fields from `importCampaign`; this command is
 * for stories imported before that parser was expanded.
 *
 * Run from apps/web:
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/refresh-imported-characters.ts <owner-user-id> <story-id> [campaign-folder]
 */

import { join, resolve } from 'node:path';
import { listEntities, updateEntityField } from '../src/lib/engine/entities';
import { readCampaignFolder } from '../src/lib/import/campaign-folder';
import { parseCharacterSheet, toEntityData } from '../src/lib/import/entity-sheet-parser';

function sameJson(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonicalJson(left)) === JSON.stringify(canonicalJson(right));
}

function canonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalJson);
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalJson(entry)]),
    );
  }
  return value;
}

async function main(): Promise<void> {
  const [ownerId, storyId] = process.argv.slice(2);
  if (ownerId === undefined || storyId === undefined) {
    console.error('Usage: npx tsx --require ./scripts/server-only-shim.cjs scripts/refresh-imported-characters.ts <owner-user-id> <story-id> [campaign-folder]');
    process.exitCode = 1;
    return;
  }

  const campaignFolder = resolve(process.argv[4] ?? join(__dirname, '..', '..', '..', 'NarutoLarp'));
  const contents = readCampaignFolder(campaignFolder);
  const sheets = Object.values(contents.characterSheets)
    .map((markdown) => parseCharacterSheet(markdown).sheet)
    .filter((sheet): sheet is NonNullable<typeof sheet> => sheet !== null);
  const sheetByName = new Map(sheets.map((sheet) => [sheet.name, sheet]));
  const entities = await listEntities(storyId, ownerId);

  let updatedFields = 0;
  for (const entity of entities) {
    if (entity.type.trim().toLowerCase() !== 'character') continue;
    const sheet = sheetByName.get(entity.name);
    if (sheet === undefined) continue;

    for (const [field, value] of Object.entries(toEntityData(sheet))) {
      if (value === undefined || sameJson(entity.data[field], value)) continue;
      await updateEntityField(entity.id, ownerId, field, value, 'Backfill from NarutoLarp character sheet.');
      updatedFields += 1;
    }
  }

  console.log(`Character fields backfilled: ${updatedFields}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
