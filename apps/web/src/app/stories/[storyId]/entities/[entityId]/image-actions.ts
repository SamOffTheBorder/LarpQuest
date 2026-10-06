'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import { deleteEntityImage, uploadEntityImage } from '@/lib/engine/entity-images';

export type ImageActionState = {
  status: 'idle' | 'error';
  message?: string;
};

const initialIdle: ImageActionState = { status: 'idle' };

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong.';
}

function extensionFor(contentType: string): string {
  const subtype = contentType.split('/')[1];
  return subtype !== undefined && subtype.length > 0 ? subtype : 'bin';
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

  try {
    await Promise.all(files.map(async (file) => {
      const bytes = new Uint8Array(await file.arrayBuffer());
      return uploadEntityImage(entityId, storyId, user.id, {
        bytes,
        contentType: file.type,
        extension: extensionFor(file.type),
      });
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
