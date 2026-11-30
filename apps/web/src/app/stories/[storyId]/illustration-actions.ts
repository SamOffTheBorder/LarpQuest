'use server';

import { revalidatePath } from 'next/cache';
import { isLiveChapter } from '@/lib/memory/live-chapters';
import { after } from 'next/server';

import { requireUser } from '@/lib/auth';
import { isChapterGenerating, isIllustrationEnabled, regenerateChapterImages, setIllustrationEnabled, setImageStyle } from '@/lib/engine/chapter-illustration';
import { FAILED_PLACEHOLDER_PROMPT } from '@/lib/engine/chapter-images-batch';
import { InsufficientRoleError, requireRole } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';

export type IllustrationActionState = { status: 'ok' | 'error'; message: string };

function errorMessage(error: unknown): string {
  // The real role error text carries user, story and role names; never surface it.
  if (error instanceof InsufficientRoleError) return 'Only the GM can do that.';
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

/** Owner/GM: sets the story's fixed art style. Empty resets to the default. */
export async function setImageStyleAction(storyId: string, style: string): Promise<IllustrationActionState> {
  const user = await requireUser();
  try {
    await setImageStyle(storyId, user.id, style);
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return { status: 'error', message: 'Art style must be 1 to 300 characters.' };
    }
    return { status: 'error', message: errorMessage(error) };
  }
  revalidatePath(`/stories/${storyId}/settings`);
  return { status: 'ok', message: style.trim().length === 0 ? 'Art style reset to the default.' : 'Art style saved. It applies to images generated from now on.' };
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
    // F1: never start a second batch while one is in flight (automatic or manual) for this chapter.
    if (await isChapterGenerating(chapterId)) {
      return { status: 'error', message: 'Images for this chapter are already generating. Wait for them to finish, then try again.' };
    }
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  after(async () => {
    try {
      await regenerateChapterImages(chapterId, user.id);
    } catch (error) {
      // Lost a race with a batch that just started: nothing failed, so leave no failed row.
      if (error instanceof Error && error.name === 'ChapterBusyError') return;
      const message = errorMessage(error);
      console.error('chapter image generation failed', { chapterId, message });
      // Leave a trace so the card is not silent: one failed row. Only owner/GM are sent
      // this row (chapter-images-data.ts); players see finished images only.
      try {
        const { error: insertError } = await createServiceRoleClient()
          .from('chapter_images')
          .insert({ chapter_id: chapterId, story_id: storyId, prompt: FAILED_PLACEHOLDER_PROMPT, status: 'failed', error: `Image generation failed: ${message}`.slice(0, 300) });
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
