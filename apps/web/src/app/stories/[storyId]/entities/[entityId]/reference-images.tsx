'use client';

import { useActionState } from 'react';

import type { EntityReferenceImage } from '@/lib/engine/entity-images';
import {
  deleteEntityImageAction,
  uploadEntityImageAction,
  type ImageActionState,
} from '@/app/stories/[storyId]/entities/[entityId]/image-actions';
import { Button } from '@/components/ui/button';

const initialState: ImageActionState = { status: 'idle' };

/**
 * Reference-image gallery + uploader for an entity (entity-image-references
 * capability). Display-only — nothing here feeds a model.
 */
export function ReferenceImages({
  storyId,
  entityId,
  images,
  currentUserId,
  canModerate,
}: {
  storyId: string;
  entityId: string;
  images: EntityReferenceImage[];
  currentUserId: string;
  canModerate: boolean;
}) {
  const boundUpload = uploadEntityImageAction.bind(null, storyId, entityId);
  const [state, action, pending] = useActionState(boundUpload, initialState);

  return (
    <div className="flex flex-col gap-3">
      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((image) => (
            <div key={image.id} className="flex flex-col gap-1">
              {image.url !== null && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image.url}
                  alt="Reference"
                  className="aspect-square w-full rounded-md object-cover"
                />
              )}
              {(image.uploadedBy === currentUserId || canModerate) && (
                <form
                  action={async () => {
                    await deleteEntityImageAction(storyId, entityId, image.id);
                  }}
                >
                  <Button type="submit" variant="ghost" size="sm" className="h-6 w-full text-xs">
                    Remove
                  </Button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      <form action={action} className="flex flex-wrap items-center gap-2">
        <input
          type="file"
          name="files"
          accept="image/*"
          multiple
          required
          className="text-sm file:mr-2 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1.5 file:text-xs"
        />
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? 'Uploading…' : 'Upload'}
        </Button>
        <span className="text-xs text-muted-foreground">Up to 5 images, 2 MB each.</span>
      </form>

      {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
    </div>
  );
}
