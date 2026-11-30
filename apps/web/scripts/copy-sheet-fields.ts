/**
 * Copy character-sheet fields from one story's entity to another story's entity, one field at a time
 * through `updateEntityField` (schema validation plus an entity_history row per field).
 *
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/copy-sheet-fields.ts \
 *     --owner <uuid> --from-story <uuid> --to-story <uuid> \
 *     --pair "Vanitas=Vanitas Lazuli" --pair "Noah=Noah Cross" [--skip description,table_secret] [--dry-run]
 *
 * Only keys present on the source and absent or different on the target are written. Keys listed in
 * `--skip` are never copied (default: description, table_secret). Prints key names and lengths only.
 */
import { updateEntityField } from '../src/lib/engine/entities';
import { createServiceRoleClient } from '../src/lib/supabase/server';

function args(name: string): string[] {
  const out: string[] = [];
  process.argv.forEach((value, i) => {
    const next = process.argv[i + 1];
    if (value === `--${name}` && next !== undefined) out.push(next);
  });
  return out;
}

async function findEntity(storyId: string, name: string): Promise<{ id: string; data: Record<string, unknown> }> {
  const { data, error } = await createServiceRoleClient()
    .from('entities')
    .select('id, data')
    .eq('story_id', storyId)
    .eq('type', 'character')
    .eq('name', name);
  if (error !== null) throw new Error(`Failed to read "${name}": ${error.message}`);
  const row = data?.[0];
  if (data === null || data.length !== 1 || row === undefined) throw new Error(`Expected exactly one character named "${name}" in story ${storyId}, found ${data?.length ?? 0}.`);
  return { id: row.id, data: (row.data ?? {}) as Record<string, unknown> };
}

async function main(): Promise<void> {
  const owner = args('owner')[0];
  const fromStory = args('from-story')[0];
  const toStory = args('to-story')[0];
  const pairs = args('pair');
  const skip = new Set(['description', 'table_secret', ...(args('skip')[0] ?? '').split(',').map((s) => s.trim()).filter(Boolean)]);
  const dryRun = process.argv.includes('--dry-run');
  if (!owner || !fromStory || !toStory || pairs.length === 0) {
    throw new Error('Usage: --owner <uuid> --from-story <uuid> --to-story <uuid> --pair "Source=Target" [...] [--skip a,b] [--dry-run]');
  }

  for (const pair of pairs) {
    const [sourceName, targetName] = pair.split('=');
    if (!sourceName || !targetName) throw new Error(`Bad --pair "${pair}".`);
    const source = await findEntity(fromStory, sourceName);
    const target = await findEntity(toStory, targetName);
    const keys = Object.keys(source.data).filter(
      (key) => !skip.has(key) && JSON.stringify(source.data[key]) !== JSON.stringify(target.data[key]),
    );
    console.log(`${sourceName} -> ${targetName}: ${keys.length} field(s)${dryRun ? ' (dry run)' : ''}`);
    for (const key of keys) {
      const size = JSON.stringify(source.data[key]).length;
      if (!dryRun) await updateEntityField(target.id, owner, key, source.data[key], `Copied from story ${fromStory} sheet`);
      console.log(`  ${key} (${size} chars)`);
    }
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'copy-sheet-fields failed.');
  process.exit(1);
});
