import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { getStoryArchiveView } from '@/lib/engine/chapters';
import { isOwner } from '@/lib/engine/membership';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { ArchiveChapterButton } from '@/app/stories/[storyId]/archive-chapter-button';
import { DeleteChapterButton } from '@/app/stories/[storyId]/delete-chapter-button';
import { DeleteOrphanTurnButton } from '@/app/stories/[storyId]/delete-orphan-turn-button';

/**
 * Owner-only per-story archive. Lists archived chapters (restore / purge) and
 * orphaned turn rows — a `published` turn whose chapter has been purged
 * (delete to free the turn number for a new turn).
 */
export default async function StoryArchivePage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = await params;
  const user = await requireUser();

  try {
    await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) {
      notFound();
    }
    throw error;
  }

  if (!(await isOwner(storyId, user.id))) {
    notFound();
  }

  const { archivedChapters, orphanTurns } = await getStoryArchiveView(storyId, user.id);
  const empty = archivedChapters.length === 0 && orphanTurns.length === 0;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold sm:text-2xl">Archive</h1>
        <Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>
          Back to story
        </Link>
      </div>

      {empty ? (
        <p className="text-muted-foreground">
          Nothing archived. Archived chapters and orphaned turn records will appear here.
        </p>
      ) : (
        <>
          {archivedChapters.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-medium">Archived chapters</h2>
              {archivedChapters.map((chapter) => (
                <Card key={chapter.id}>
                  <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="text-base">Chapter {chapter.turnNumber}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                      <ArchiveChapterButton
                        storyId={storyId}
                        chapterId={chapter.id}
                        turnNumber={chapter.turnNumber}
                        archived
                      />
                      <DeleteChapterButton
                        storyId={storyId}
                        chapterId={chapter.id}
                        turnNumber={chapter.turnNumber}
                      />
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="line-clamp-3 whitespace-pre-wrap font-serif text-sm text-muted-foreground">
                      {chapter.prose}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </section>
          )}

          {orphanTurns.length > 0 && (
            <section className="flex flex-col gap-3">
              <h2 className="text-lg font-medium">Orphaned turn records</h2>
              <p className="text-sm text-muted-foreground">
                A turn was played for this number but its chapter has been permanently
                deleted. Deleting the turn record frees the number for a new turn.
              </p>
              {orphanTurns.map((turn) => (
                <Card key={turn.id}>
                  <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <CardTitle className="text-base">Turn {turn.turnNumber}</CardTitle>
                    <DeleteOrphanTurnButton
                      storyId={storyId}
                      turnId={turn.id}
                      turnNumber={turn.turnNumber}
                    />
                  </CardHeader>
                  <CardFooter>
                    <span className="text-xs text-muted-foreground">
                      Played {new Date(turn.createdAt).toLocaleDateString()}
                    </span>
                  </CardFooter>
                </Card>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
