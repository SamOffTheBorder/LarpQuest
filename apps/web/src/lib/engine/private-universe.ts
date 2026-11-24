import 'server-only';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { privateUniverseSchema } from './rule-visibility';

/** Trusted engine read: never return this result directly from a member action. */
export async function loadPrivateUniverseForEngine(
  universeId: string, version: number, context: { storyId: string } | { ownerId: string },
) {
  const client = createServiceRoleClient();
  const pin = { p_universe_id: universeId, p_version: version };
  const { data, error } = await ('storyId' in context
    ? client.rpc('load_private_universe_for_story', { ...pin, p_story_id: context.storyId })
    : client.rpc('load_private_universe_for_owner', { ...pin, p_owner_id: context.ownerId })
  ).maybeSingle();
  if (error) throw new Error(`Failed to read private universe content: ${error.message}`);
  return data === null ? null : privateUniverseSchema.parse(data);
}

/** One session-authorized statement checks this story, viewer and current pin. */
export async function loadPrivateUniverseForViewer(universeId: string, version: number, storyId: string) {
  const client = await createClient();
  const { data, error } = await client.rpc('load_private_universe_for_viewer', {
    p_story_id: storyId, p_universe_id: universeId, p_version: version,
  }).maybeSingle();
  if (error) throw new Error(`Failed to read private universe content: ${error.message}`);
  return data === null ? null : privateUniverseSchema.parse(data);
}
