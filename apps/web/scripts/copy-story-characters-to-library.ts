/**
 * Copy story characters into one user's profile library. Uses the same
 * function as the "Save to my library" server action (design D8): base text
 * keys, name and up to 8 images only; the story entity and history are never
 * touched. Run from apps/web with:
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/copy-story-characters-to-library.ts \
 *     --owner <uuid> --story <uuid> (--entity <uuid> | --entity-name <name>)... [--dry-run]
 *
 * --owner must be the story owner, a GM, or the player who controls the entity
 * (the same rule as the in-app button). Reruns are idempotent: a character
 * whose name is already in that owner's library is skipped and reported as
 * "already in library".
 *
 * --dry-run writes nothing and prints only character names, copied keys and
 * skipped keys, never field values.
 */
import { isUuid } from '../src/lib/engine/character-refs';
import { saveEntityToLibrary } from '../src/lib/profile/story-copy';
import { createServiceRoleClient } from '../src/lib/supabase/server';

interface Args {
  owner: string;
  story: string;
  entityIds: string[];
  entityNames: string[];
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args | string {
  let owner = '';
  let story = '';
  const entityIds: string[] = [];
  const entityNames: string[] = [];
  let dryRun = false;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--dry-run') {
      dryRun = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith('--')) return `Missing value for ${flag}.`;
    i += 1;
    if (flag === '--owner') owner = value;
    else if (flag === '--story') story = value;
    else if (flag === '--entity') entityIds.push(value);
    else if (flag === '--entity-name') entityNames.push(value);
    else return `Unknown flag ${flag}.`;
  }
  if (!isUuid(owner)) return '--owner must be a user uuid.';
  if (!isUuid(story)) return '--story must be a story uuid.';
  if (entityIds.some((id) => !isUuid(id))) return '--entity must be an entity uuid.';
  if (entityIds.length + entityNames.length === 0) return 'Give at least one --entity or --entity-name.';
  return { owner, story, entityIds, entityNames, dryRun };
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));
  if (typeof parsed === 'string') {
    console.error(parsed);
    console.error('Usage: copy-story-characters-to-library.ts --owner <uuid> --story <uuid> (--entity <uuid> | --entity-name <name>)... [--dry-run]');
    process.exitCode = 1;
    return;
  }
  const service = createServiceRoleClient();
  const ids = new Set(parsed.entityIds);

  for (const name of parsed.entityNames) {
    const { data, error } = await service.from('entities').select('id').eq('story_id', parsed.story).eq('name', name);
    if (error) throw new Error(`Could not look up "${name}": ${error.message}`);
    if (data === null || data.length !== 1) {
      console.error(`Skipped "${name}": ${data?.length ?? 0} exact matches (need exactly 1).`);
      process.exitCode = 1;
      continue;
    }
    ids.add(data[0]!.id);
  }

  for (const entityId of ids) {
    try {
      const result = await saveEntityToLibrary(
        { db: service, libraryDb: service, service },
        parsed.story,
        entityId,
        parsed.owner,
        { dryRun: parsed.dryRun, skipIfExists: true },
      );
      if (result.alreadyInLibrary) {
        console.log(`${parsed.dryRun ? '[dry-run] ' : ''}${result.name}: already in library, skipped`);
        continue;
      }
      console.log(
        `${parsed.dryRun ? '[dry-run] ' : ''}${result.name}: copied [${result.copiedKeys.join(', ')}]; skipped [${result.skippedKeys
          .map((s) => s.key)
          .join(', ')}]; images ${result.imagesCopied} copied, ${result.imagesSkipped.length} skipped`,
      );
    } catch (error) {
      console.error(`Entity ${entityId} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      process.exitCode = 1;
    }
  }
}

void main();
