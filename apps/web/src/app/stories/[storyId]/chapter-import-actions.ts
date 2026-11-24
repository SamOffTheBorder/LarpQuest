'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import {
  addManualChapter,
  ManualChapterValidationError,
} from '@/lib/engine/manual-chapters';

export type AddChapterActionState = {
  status: 'idle' | 'error';
  message?: string;
};

export async function addChapterAction(
  storyId: string,
  _previousState: AddChapterActionState,
  formData: FormData,
): Promise<AddChapterActionState> {
  const user = await requireUser();
  const prose = formData.get('prose');

  if (typeof prose !== 'string') {
    return { status: 'error', message: 'Paste or upload chapter text before saving.' };
  }

  let chapter;
  try {
    chapter = await addManualChapter(storyId, user.id, prose);
  } catch (error) {
    if (error instanceof ManualChapterValidationError) {
      return { status: 'error', message: error.message };
    }
    return {
      status: 'error',
      message: error instanceof Error ? error.message : 'The chapter could not be added.',
    };
  }

  revalidatePath(`/stories/${storyId}`);
  revalidatePath(`/stories/${storyId}/chapters`);
  redirect(`/stories/${storyId}/chapters#chapter-${chapter.turnNumber}`);
}
