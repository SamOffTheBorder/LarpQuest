import 'server-only';

import { createServiceRoleClient } from '@/lib/supabase/server';
import { onlyLiveChapters } from '@/lib/memory/live-chapters';

/**
 * Live chapters (not hidden, archived or rolled back), oldest first, as raw
 * prose. For prompt context only: callers must still `stripGmNotes`. Unlike
 * `listChapters` (reader-UI oriented, includes hidden chapters for GMs and
 * rolled-back chapters for everyone) this never returns non-live material.
 */
export async function listLiveChapterProse(storyId: string): Promise<{ turnNumber: number; prose: string }[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await onlyLiveChapters(
    supabase.from('chapters').select('turn_number, prose').eq('story_id', storyId),
  ).order('turn_number', { ascending: true });

  if (error !== null) {
    throw new Error(`Failed to load live chapters: ${error.message}`);
  }

  return (data ?? []).map((row) => ({ turnNumber: row.turn_number as number, prose: row.prose as string }));
}
