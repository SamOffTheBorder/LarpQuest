'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import { deleteEntityImage, uploadEntityImage } from '@/lib/engine/entity-images';

export type ImageActionState = {
  status: 'idle' | 'error';
  message?: string;
};

const initialIdle: ImageActionState = { status: 'idle' };

/** Must stay in step with next.config.ts serverActions.bodySizeLimit (5 x 2 MB plus multipart overhead). */
const MAX_FILES_PER_UPLOAD = 5;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

export async function uploadEntityImageAction(
  storyId: string,
  entityId: string,
  _prevState: ImageActionState,
  formData: FormData,
): Promise<ImageActionState> {
  const user = await requireUser();
  const files = formData.getAll('files').filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (files.length === 0) {
    return { status: 'error', message: 'Choose one or more image files.' };
  }
  if (files.length > MAX_FILES_PER_UPLOAD) {
    return { status: 'error', message: `Upload at most ${MAX_FILES_PER_UPLOAD} images at a time.` };
  }

  try {
    await Promise.all(files.map(async (file) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      return uploadEntityImage(entityId, storyId, user.id, { bytes });
    }));
  } catch (error) {
    return { status: 'error', message: errorMessage(error) };
  }

  revalidatePath(`/stories/${storyId}/entities/${entityId}`);
  return initialIdle;
}

export async function deleteEntityImageAction(
  storyId: string,
  entityId: string,
  imageId: string,
): Promise<void> {
  const user = await requireUser();
  await deleteEntityImage(imageId, user.id);
  revalidatePath(`/stories/${storyId}/entities/${entityId}`);
}
