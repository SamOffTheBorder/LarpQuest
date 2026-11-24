import 'server-only';

import { createServiceRoleClient } from '@/lib/supabase/server';
import { VoiceCastQueryError, type VoiceCastRepo } from '@/lib/voice-lab/cast';

/**
 * The generated database types do not know the `voice_cast` table or its two
 * RPCs until the migration is applied and types are regenerated, so this one
 * boundary uses a narrow structural type instead of widening the generated one.
 */
interface UntypedClient {
  from(table: 'voice_cast'): {
    select(columns: string): {
      eq(column: string, value: string): PromiseLike<{ data: { entity_id: string }[] | null; error: { message: string; code?: string } | null }>;
    };
  };
  rpc(
    fn: 'add_voice_cast_member' | 'remove_voice_cast_member',
    args: { p_story_id: string; p_entity_id: string; p_user_id: string },
  ): PromiseLike<{ data: boolean | null; error: { message: string } | null }>;
}

function client(): UntypedClient {
  return createServiceRoleClient() as unknown as UntypedClient;
}

export const voiceCastRepo: VoiceCastRepo = {
  async listCastEntityIds(storyId) {
    const { data, error } = await client().from('voice_cast').select('entity_id').eq('story_id', storyId);
    if (error) throw new VoiceCastQueryError(`Failed to list voice cast: ${error.message}`, error.code);
    return new Set((data ?? []).map((row) => row.entity_id));
  },
  async add(storyId, entityId, userId) {
    const { data, error } = await client().rpc('add_voice_cast_member', { p_story_id: storyId, p_entity_id: entityId, p_user_id: userId });
    if (error) throw new Error(`Failed to add to voice cast: ${error.message}`);
    return data === true;
  },
  async remove(storyId, entityId, userId) {
    const { data, error } = await client().rpc('remove_voice_cast_member', { p_story_id: storyId, p_entity_id: entityId, p_user_id: userId });
    if (error) throw new Error(`Failed to remove from voice cast: ${error.message}`);
    return data === true;
  },
};
