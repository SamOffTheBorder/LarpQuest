import type { ChapterImageView } from '@/app/stories/[storyId]/chapter-images-data';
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
}: {
  storyId: string;
  chapterId: string;
  images: readonly ChapterImageView[];
  startOpen: boolean;
  isGM: boolean;
}) {
  if (images.length === 0) {
    return isGM ? (
      <aside className="mt-4 lg:mt-0">
        <GenerateImagesButton storyId={storyId} chapterId={chapterId} label="Generate images" />
      </aside>
    ) : null;
  }
  const hasFailed = images.some((image) => image.status === 'failed');
  return (
    <aside className="mt-4 lg:mt-0">
      <details open={startOpen} className="rounded-md border p-2">
        <summary className="cursor-pointer text-sm font-medium">Images ({images.length})</summary>
        <div className="mt-2 flex flex-col gap-3">
          {images.map((image) =>
            image.status === 'complete' && image.url !== null ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={image.id} src={image.url} alt="Chapter illustration" loading="lazy" className="w-full rounded-md" />
            ) : image.status === 'failed' ? (
              <p key={image.id} className="rounded-md border border-destructive/40 p-2 text-xs text-destructive">
                Image failed{image.error !== null ? `: ${image.error}` : '.'}
              </p>
            ) : (
              <p key={image.id} className="rounded-md border p-2 text-xs text-muted-foreground">
                Image queued. It can take a minute or two.
              </p>
            ),
          )}
          {isGM && <GenerateImagesButton storyId={storyId} chapterId={chapterId} label={hasFailed ? 'Retry' : 'Regenerate images'} />}
        </div>
      </details>
    </aside>
  );
}
