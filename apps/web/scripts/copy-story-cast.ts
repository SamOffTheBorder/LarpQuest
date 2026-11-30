/**
 * Copy the uncontrolled (NPC) characters of one story into another story through `createEntity`
 * (schema validation plus a creating entity_history row each). Skips names the target already has.
 *
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/copy-story-cast.ts \
 *     --owner <uuid> --from-story <uuid> --to-story <uuid> [--dry-run]
 *
 * Player-controlled characters (controlled_by set) are never copied. Prints names only.
 */
import { createEntity } from '../src/lib/engine/entities';
import { createServiceRoleClient } from '../src/lib/supabase/server';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function names(storyId: string): Promise<Set<string>> {
  const { data, error } = await createServiceRoleClient().from('entities').select('name').eq('story_id', storyId).eq('type', 'character');
  if (error !== null) throw new Error(`Failed to read target cast: ${error.message}`);
  return new Set((data ?? []).map((row) => row.name));
}

async function main(): Promise<void> {
  const owner = arg('owner');
  const fromStory = arg('from-story');
  const toStory = arg('to-story');
  const dryRun = process.argv.includes('--dry-run');
  if (!owner || !fromStory || !toStory) throw new Error('Usage: --owner <uuid> --from-story <uuid> --to-story <uuid> [--dry-run]');

  const { data, error } = await createServiceRoleClient()
    .from('entities')
    .select('name, data')
    .eq('story_id', fromStory)
    .eq('type', 'character')
    .is('controlled_by', null)
    .order('name');
  if (error !== null) throw new Error(`Failed to read source cast: ${error.message}`);

  const existing = await names(toStory);
  let created = 0;
  for (const row of data ?? []) {
    if (existing.has(row.name)) {
      console.log(`skip (exists): ${row.name}`);
      continue;
    }
    if (!dryRun) await createEntity(toStory, owner, { type: 'character', name: row.name, data: (row.data ?? {}) as Record<string, unknown>, controlledBy: null });
    existing.add(row.name);
    created += 1;
    console.log(`${dryRun ? 'would create' : 'created'}: ${row.name}`);
  }
  console.log(`${created} character(s)${dryRun ? ' (dry run)' : ''}`);
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : 'copy-story-cast failed.');
  process.exit(1);
});
