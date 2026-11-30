/**
 * Create one character through `createEntity` (schema validation plus the creating entity_history row).
 *
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/create-character.ts \
 *     --owner <uuid> --story <uuid> --name "Gino" --data-file <path.json> [--dry-run]
 *
 * `--data-file` is a JSON object of sheet fields. Refuses if a character with that name already exists.
 * Prints key names and lengths only.
 */
import { readFileSync } from 'node:fs';
import { createEntity } from '../src/lib/engine/entities';
import { createServiceRoleClient } from '../src/lib/supabase/server';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const owner = arg('owner');
  const story = arg('story');
  const name = arg('name');
  const file = arg('data-file');
  if (!owner || !story || !name || !file) throw new Error('Need --owner, --story, --name and --data-file.');
  const data = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const { data: existing, error } = await createServiceRoleClient()
    .from('entities').select('id').eq('story_id', story).eq('type', 'character').eq('name', name);
  if (error !== null) throw new Error(`Lookup failed: ${error.message}`);
  if ((existing?.length ?? 0) > 0) throw new Error(`"${name}" already exists in story ${story}.`);
  console.log(`fields: ${Object.entries(data).map(([k, v]) => `${k}(${String(v).length})`).join(', ')}`);
  if (process.argv.includes('--dry-run')) { console.log('dry run: nothing created'); return; }
  await createEntity(story, owner, { type: 'character', name, data, controlledBy: null });
  console.log(`created ${name}`);
}

main().catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
