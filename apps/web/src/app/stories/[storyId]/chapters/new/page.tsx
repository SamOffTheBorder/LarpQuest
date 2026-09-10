import Link from 'next/link';
import { notFound } from 'next/navigation';

import { ChapterImportForm } from '@/app/stories/[storyId]/chapter-import-form';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireUser } from '@/lib/auth';
import { InsufficientRoleError, requireRole } from '@/lib/engine/membership';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';

export default async function NewChapterPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = await params;
  const user = await requireUser();
  let story;

  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    story = await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError || error instanceof InsufficientRoleError) notFound();
    throw error;
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Add a chapter</h1>
          <p className="text-sm text-muted-foreground">{story.title}</p>
        </div>
        <Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>
          Back to story
        </Link>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Use your own chapter text</CardTitle>
          <CardDescription>
            Paste a chapter directly or load a plain-text .txt file. The chapter will be published
            immediately as the next chapter and will not use AI generation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChapterImportForm storyId={storyId} />
        </CardContent>
      </Card>
    </main>
  );
}
