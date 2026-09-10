import 'server-only';

import { requireRole } from '@/lib/engine/membership';
import { MAX_MANUAL_CHAPTER_CHARACTERS } from '@/lib/engine/manual-chapter-constants';
import { createServiceRoleClient } from '@/lib/supabase/server';

export { MAX_MANUAL_CHAPTER_CHARACTERS } from '@/lib/engine/manual-chapter-constants';

export class ManualChapterValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManualChapterValidationError';
  }
}

export interface ManualChapterResult {
  id: string;
  turnNumber: number;
}

/** Append owner/GM-supplied prose as the next chapter in the story. */
export async function addManualChapter(
  storyId: string,
  userId: string,
  prose: string,
): Promise<ManualChapterResult> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const normalized = prose.trim();
  if (normalized.length === 0) {
    throw new ManualChapterValidationError('Paste or upload chapter text before saving.');
  }

  if (normalized.length > MAX_MANUAL_CHAPTER_CHARACTERS) {
    throw new ManualChapterValidationError(
      `Chapter text is too large. Keep it under ${MAX_MANUAL_CHAPTER_CHARACTERS.toLocaleString()} characters.`,
    );
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc('add_manual_chapter', {
    p_story_id: storyId,
    p_user_id: userId,
    p_prose: normalized,
  });

  if (error !== null || data === null) {
    throw new Error(error?.message ?? 'The chapter could not be added.');
  }

  const chapter = data as unknown as { id: string; turn_number: number };
  return { id: chapter.id, turnNumber: chapter.turn_number };
}
