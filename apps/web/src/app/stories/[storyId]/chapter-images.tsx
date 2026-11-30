import type { ChapterImageView } from '@/app/stories/[storyId]/chapter-images-data';
import { ImageModelLine } from '@/app/stories/[storyId]/image-model-line';
import type { IllustratorNote } from '@/lib/ai/illustrator-note';
import { ImageLightbox } from '@/app/stories/[storyId]/image-lightbox';
import { GenerateImagesButton } from '@/app/stories/[storyId]/chapter-image-buttons';

/**
 * A chapter's images. The newest chapter starts open; older chapters are
 * collapsed behind "Images (n)". Nothing is deleted. Queued and failed states
 * are visible; owner/GM get Generate and Retry.
 */
export function ChapterImages({
  storyId,
  chapterId,
  images,
  startOpen,
  isGM,
  imageNote,
  autoGenerating = false,
}: {
  storyId: string;
  chapterId: string;
  images: readonly ChapterImageView[];
  startOpen: boolean;
  isGM: boolean;
  /** Owner/GM only: the image model in use. */
  imageNote?: IllustratorNote | undefined;
  /** Illustration is on and this chapter's images are still being generated automatically. */
  autoGenerating?: boolean;
}) {
  if (images.length === 0) {
    return isGM ? (
      <aside className="mt-4 flex flex-col gap-1 lg:mt-0">
        {autoGenerating && (
          <p className="rounded-md border p-2 text-xs text-muted-foreground">
            Images are being generated. This can take a minute or two. Reload to check; the button below is a manual fallback.
          </p>
        )}
        <ImageModelLine storyId={storyId} note={imageNote} />
        <GenerateImagesButton storyId={storyId} chapterId={chapterId} label="Generate images" />
      </aside>
    ) : null;
  }
  const completeImages = images.flatMap((image) => (image.status === 'complete' && image.url !== null ? [{ id: image.id, url: image.url }] : []));
  const hasFailed = images.some((image) => image.status === 'failed');
  return (
    <aside className="mt-4 lg:mt-0">
      <details open={startOpen} className="rounded-md border p-2">
        <summary className="cursor-pointer text-sm font-medium">Images ({images.length})</summary>
        <div className="mt-2 flex flex-col gap-3">
          <ImageLightbox images={completeImages} />
          {images.map((image) =>
            image.status === 'failed' ? (
              <p key={image.id} className="rounded-md border border-destructive/40 p-2 text-xs text-destructive">
                Image failed{image.error !== null ? `: ${image.error}` : '.'}
              </p>
            ) : image.status === 'complete' && image.url !== null ? null : (
              <p key={image.id} className="rounded-md border p-2 text-xs text-muted-foreground">
                Image queued. It can take a minute or two.
              </p>
            ),
          )}
          {isGM && <ImageModelLine storyId={storyId} note={imageNote} />}
          {isGM && <GenerateImagesButton storyId={storyId} chapterId={chapterId} label={hasFailed ? 'Retry' : 'Regenerate images'} />}
        </div>
      </details>
    </aside>
  );
}
