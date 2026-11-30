/**
 * Create a story pinned to an existing universe's latest version, for a given
 * owner. Same RPC and model preset as `createStory`, minus its session-bound
 * universe-access check (a standalone script has no browser cookies); the
 * owner/visibility check is done here with the service role instead.
 *
 *   npx tsx --require ./scripts/server-only-shim.cjs scripts/create-universe-story.ts \
 *     --owner <uuid> --universe <uuid> --title "<title>" [--rating mature]
 */
import { fastDefaultModelConfig, mergeModelPreset, resolveCreationPreset, withNewStoryPassDefaults } from '../src/lib/ai/roles';
import { CONTENT_RATINGS } from '../src/lib/engine/content-ratings';
import { getLatestUniverseVersion } from '../src/lib/engine/universes';
import { toJson } from '../src/lib/supabase/json';
import { createServiceRoleClient } from '../src/lib/supabase/server';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main(): Promise<void> {
  const owner = arg('owner');
  const universe = arg('universe');
  const title = arg('title');
  const rating = arg('rating') ?? 'mature';
  if (!owner || !universe || !title) throw new Error('Usage: --owner <uuid> --universe <uuid> --title <text> [--rating <rating>]');
  if (!(CONTENT_RATINGS as readonly string[]).includes(rating)) throw new Error(`Unknown rating "${rating}".`);

  const supabase = createServiceRoleClient();
  const { data: uni, error: uniError } = await supabase.from('universes').select('id, owner_id').eq('id', universe).maybeSingle();
  if (uniError !== null) throw new Error(`Failed to read universe: ${uniError.message}`);
  if (uni === null) throw new Error('Universe not found.');
  if (uni.owner_id !== owner) throw new Error('Universe is not owned by that owner.');

  const pin = await getLatestUniverseVersion(universe);
  const { data, error } = await supabase.rpc('create_story', {
    p_owner_id: owner,
    p_title: title,
    p_content_rating: rating as (typeof CONTENT_RATINGS)[number],
    p_model_config: toJson(withNewStoryPassDefaults(mergeModelPreset(resolveCreationPreset('hosted', undefined) ?? fastDefaultModelConfig(), {}))),
    p_universe_id: pin.universeId,
    p_universe_version: pin.version,
  });
  if (error !== null || data === null) throw new Error(`Failed to create story: ${error?.message ?? 'no row returned'}`);
  const story = data as { id: string; title: string };
  console.log(`Created story ${story.id} ("${story.title}") on universe ${pin.universeId} v${pin.version}.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'create-universe-story failed.');
  process.exit(1);
});
