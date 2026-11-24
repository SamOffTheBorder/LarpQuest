'use server';

import { revalidatePath } from 'next/cache';
import { isLiveChapter } from '@/lib/memory/live-chapters';
import { after } from 'next/server';

import { requireUser } from '@/lib/auth';
import { isIllustrationEnabled, regenerateChapterImages, setIllustrationEnabled } from '@/lib/engine/chapter-illustration';
import { requireRole } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';

export type IllustrationActionState = { status: 'ok' | 'error'; message: string };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

/** Owner/GM: turns chapter illustration on or off for this story. */
export async function setIllustrationAction(storyId: string, enabled: boolean): Promise<IllustrationActionState> {
  const user = await requireUser();
  try {
    await setIllustrationEnabled(storyId, user.id, enabled);
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }
  revalidatePath(`/stories/${storyId}/settings`);
  return { status: 'ok', message: enabled ? 'Chapter illustration is on.' : 'Chapter illustration is off. Existing images are kept.' };
}

/**
 * Owner/GM: (re)generate a chapter's images. Prompts are rebuilt from the
 * chapter's public prose first (the provenance rule), then each image renders in
 * the background (about 90 seconds each), so this returns at once.
 */
export async function generateChapterImagesAction(storyId: string, chapterId: string): Promise<IllustrationActionState> {
  const user = await requireUser();
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const supabase = createServiceRoleClient();
    const { data: chapter, error } = await supabase.from('chapters').select('story_id, hidden_at, archived_at, rolled_back_at').eq('id', chapterId).single();
    if (error !== null || chapter.story_id !== storyId) return { status: 'error', message: 'Chapter not found in this story.' };
    // A hidden chapter's prose must not leave the system: refuse on the server.
    if (!isLiveChapter(chapter)) {
      return { status: 'error', message: 'This chapter is hidden. Unhide it before generating images; its text is not sent out while hidden.' };
    }
    const { data: story, error: storyError } = await supabase.from('stories').select('turn_config').eq('id', storyId).single();
    if (storyError !== null) return { status: 'error', message: 'Story not found.' };
    if (!isIllustrationEnabled(story.turn_config as Record<string, unknown> | null)) {
      return { status: 'error', message: 'Chapter illustration is off. Turn it on in Settings first.' };
    }
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  after(async () => {
    try {
      await regenerateChapterImages(chapterId, user.id);
    } catch (error) {
      const message = errorMessage(error);
      console.error('chapter image generation failed', { chapterId, message });
      // Leave a trace so the card is not silent: one failed row. Only owner/GM are sent
      // this row (chapter-images-data.ts); players see finished images only.
      try {
        const { error: insertError } = await createServiceRoleClient()
          .from('chapter_images')
          .insert({ chapter_id: chapterId, story_id: storyId, prompt: 'Image generation failed', status: 'failed', error: `Image generation failed: ${message}`.slice(0, 300) });
        if (insertError !== null) {
          console.error('could not record chapter image failure', { chapterId, message: insertError.message });
        }
      } catch (recordError) {
        console.error('could not record chapter image failure', { chapterId, message: errorMessage(recordError) });
      }
    }
  });
  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/chapters`);
  return { status: 'ok', message: 'Generating images. This takes a minute or two per image; refresh to see them.' };
}
