import 'server-only';

import { assertMember } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { parseChapterTranscript } from './chapter-parser';

/** Source provenance is the evidence for import attribution; a missing
 * validation report alone also occurs on legacy generated chapters. */
export async function getImportedChapterNumbers(storyId: string, userId: string): Promise<Set<number>> {
  await assertMember(storyId, userId);
  const { data, error } = await createServiceRoleClient().from('story_import_sources')
    .select('content').eq('story_id', storyId).eq('source_path', 'OGFile.md').maybeSingle();
  if (error !== null) throw new Error(`Failed to read imported chapter provenance: ${error.message}`);
  return new Set(data === null ? [] : parseChapterTranscript(data.content).chapters.map((chapter) => chapter.number));
}
