import Link from "next/link";
import { notFound } from "next/navigation";

import { listChapterRelevantEntityIds, listChapters } from "@/lib/engine/chapters";
import { listEntities } from "@/lib/engine/entities";
import { isOwner, listMembers } from "@/lib/engine/membership";
import { StoryNotFoundError } from "@/lib/engine/stories";
import { searchQuery } from "@/lib/search/text";
import { illustratorNote } from "@/lib/ai/illustrator-note";
import { loadChapterImages, imagesStartOpen } from "@/app/stories/[storyId]/chapter-images-data";
import { ChapterCard } from "@/app/stories/[storyId]/chapter-card";
import { ChapterNav } from "@/app/stories/[storyId]/chapter-nav";
import { ChapterReader } from "@/app/stories/[storyId]/chapter-reader";
import { loadChapterDiceData } from "@/app/stories/[storyId]/chapter-dice-data";
import { getStoryDiceEnabled } from "@/lib/engine/dice-switch";
import {
  getRequestRole,
  getRequestStory,
  getRequestUser,
} from "@/app/stories/[storyId]/story-context";
import { buttonVariants } from "@/components/ui/button";

export default async function ChaptersPage({
  params,
  searchParams,
}: {
  params: Promise<{ storyId: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { storyId } = await params;
  const query = searchQuery((await searchParams).q);
  const user = await getRequestUser();

  let story: Awaited<ReturnType<typeof getRequestStory>>;
  // Gate: any member (getStory checks membership itself).
  try {
    story = await getRequestStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) notFound();
    throw error;
  }

  const [chapters, owner, entities, role, members] = await Promise.all([
    listChapters(storyId, user.id),
    isOwner(storyId, user.id),
    listEntities(storyId, user.id),
    getRequestRole(storyId, user.id),
    listMembers(storyId, user.id),
  ]);
  const isGM = role === "owner" || role === "gm";

  const diceEnabled = await getStoryDiceEnabled(storyId);
  const [chapterEntityIds, chapterDice] = await Promise.all([
    listChapterRelevantEntityIds(storyId, user.id, chapters.map((c) => c.id)),
    diceEnabled ? loadChapterDiceData({ storyId, userId: user.id, chapters, members }) : Promise.resolve(new Map<string, never>()),
  ]);

  const chapterImages = await loadChapterImages({ storyId, userId: user.id, chapters, canSeeErrors: isGM });
  const newestChapterId = chapters.length > 0 ? chapters[chapters.length - 1]!.id : null;
  const newestFirst = [...chapters].reverse();
  const navItems = newestFirst.map((chapter) => ({
    id: `chapter-${chapter.turnNumber}`,
    turnNumber: chapter.turnNumber,
  }));

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold sm:text-2xl">Chapters</h1>
        <div className="flex flex-wrap items-center gap-2">
          {isGM && (
            <Link
              href={`/stories/${storyId}/chapters/new`}
              className={buttonVariants({ variant: "outline" })}
            >
              Add chapter
            </Link>
          )}
          {owner && (
            <Link
              href={`/stories/${storyId}/archive`}
              className={buttonVariants({ variant: "outline" })}
            >
              Archived Chapters
            </Link>
          )}
        </div>
      </div>

      {chapters.length === 0 ? (
        <p className="text-muted-foreground">No chapters published yet.</p>
      ) : (
        <ChapterReader key={query} initialQuery={query}>
          <ChapterNav chapters={navItems} storyId={storyId} />
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            {newestFirst.map((chapter) => (
              <ChapterCard
                key={chapter.id}
                storyId={storyId}
                chapter={chapter}
                isGM={isGM}
                owner={owner}
                entities={entities}
                chapterEntityIds={chapterEntityIds.get(chapter.id) ?? []}
                diceRolls={chapterDice.get(chapter.id)}
                images={chapterImages.get(chapter.id) ?? []}
                imagesStartOpen={imagesStartOpen(chapter.id, newestChapterId)}
                imageNote={isGM ? illustratorNote(story.modelConfig) : undefined}
                illustrationEnabled={story.illustrationEnabled}
              />
            ))}
          </div>
        </ChapterReader>
      )}
    </main>
  );
}
