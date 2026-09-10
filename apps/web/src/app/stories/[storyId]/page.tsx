import { notFound } from "next/navigation";
import Link from "next/link";

import { requireUser } from "@/lib/auth";
import { listChapterRelevantEntityIds, listChapters } from "@/lib/engine/chapters";
import { listEntities } from "@/lib/engine/entities";
import { isOwner, listMembers } from "@/lib/engine/membership";
import { StoryNotFoundError, getStory } from "@/lib/engine/stories";
import { getLiveTurn, listSubmissionsForTurn } from "@/lib/engine/turns";
import { getStoryCostUsd } from "@/lib/engine/usage-summary";
import { buildDeploymentPreflight } from "@/lib/ai/deployment-preflight";
import { ArchiveButton } from "@/app/stories/[storyId]/archive-button";
import { DeleteStoryButton } from "@/app/stories/[storyId]/delete-story-button";
import { DeploymentPreflightBadge } from "@/app/stories/[storyId]/deployment-preflight-badge";
import { ArchiveChapterButton } from "@/app/stories/[storyId]/archive-chapter-button";
import { ChapterEditPanel } from "@/app/stories/[storyId]/chapter-edit-panel";
import { VoiceLabRenderButton } from "@/app/stories/[storyId]/voice-lab-render-controls";
import { HideChapterButton } from "@/app/stories/[storyId]/hide-chapter-button";
import { ReportChapterButton } from "@/app/stories/[storyId]/report-chapter-button";
import { RollbackButton } from "@/app/stories/[storyId]/rollback-button";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ChapterProse } from "@/components/chapter-prose";
import { ChapterNav } from "@/app/stories/[storyId]/chapter-nav";
import { ChapterQuickStatus } from "@/app/stories/[storyId]/chapter-quick-status";
import { TurnPanel } from "@/app/stories/[storyId]/turn-panel";
import { getServerTurnPrefs } from "@/lib/turn-prefs/get-preferences";

export default async function StoryPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = await params;
  const user = await requireUser();

  let story;
  try {
    story = await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) {
      notFound();
    }
    throw error;
  }

  const [
    chapters,
    liveTurn,
    costUsd,
    owner,
    entities,
    members,
    turnPrefs,
  ] = await Promise.all([
    listChapters(storyId, user.id),
    getLiveTurn(storyId, user.id),
    getStoryCostUsd(storyId, user.id),
    isOwner(storyId, user.id),
    listEntities(storyId, user.id),
    listMembers(storyId, user.id),
    getServerTurnPrefs(),
  ]);

  const claimedEntityIds = entities
    .filter((entity) => entity.controlledBy !== null)
    .map((entity) => entity.id);

  const chapterRelevantEntityIds = await listChapterRelevantEntityIds(
    storyId,
    user.id,
    chapters.map((chapter) => chapter.id),
  );

  // Owner and GM share the same story-action authority, so both get the
  // GM sections.
  const myRole =
    members.find((member) => member.userId === user.id)?.role ?? null;
  const isGM = myRole === "owner" || myRole === "gm";

  const myCharacters = entities
    .filter((entity) => entity.controlledBy === user.id)
    .map((entity) => ({ id: entity.id, name: entity.name }));

  const submissions =
    liveTurn !== null ? await listSubmissionsForTurn(liveTurn.id, user.id) : [];

  const chapterNavItems = [...chapters]
    .reverse()
    .map((chapter) => ({
      id: `chapter-${chapter.turnNumber}`,
      turnNumber: chapter.turnNumber,
    }));
  const recentGenerationDurationsMs = chapters
    .map((chapter) => chapter.generationDurationMs)
    .filter((duration): duration is number => duration !== null)
    .slice(-5);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 p-4 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold sm:text-2xl">{story.title}</h1>
            {story.status === "archived" && (
              <Badge variant="secondary">Archived</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Turn {story.currentTurn} &middot; ${costUsd.toFixed(4)} spent
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <Link
            href={`/stories/${storyId}/search`}
            className={buttonVariants({ variant: "outline" })}
          >
            Search
          </Link>
          <Link
            href={`/stories/${storyId}/export`}
            className={buttonVariants({ variant: "outline" })}
          >
            Export
          </Link>
          <Link
            href={`/stories/${storyId}/entities`}
            className={buttonVariants({ variant: "outline" })}
          >
            Entities
          </Link>
          <Link
            href={`/stories/${storyId}/members`}
            className={buttonVariants({ variant: "outline" })}
          >
            Members
          </Link>
          <Link
            href={`/stories/${storyId}/consistency`}
            className={buttonVariants({ variant: "outline" })}
          >
            Consistency
          </Link>
          <Link
            href={`/stories/${storyId}/rules`}
            className={buttonVariants({ variant: "outline" })}
          >
            Rules
          </Link>
          <Link
            href={`/stories/${storyId}/world`}
            className={buttonVariants({ variant: "outline" })}
          >
            World
          </Link>
          {isGM && <Link href={`/stories/${storyId}/settings`} className={buttonVariants({ variant: "outline" })}>Settings</Link>}
          {isGM && <Link href={`/stories/${storyId}/chapters/new`} className={buttonVariants({ variant: "outline" })}>Add chapter</Link>}
          {isGM && <Link href={`/stories/${storyId}/voice-lab`} className={buttonVariants({ variant: "outline" })}>Voice Lab</Link>}
          {owner && (
            <Link
              href={`/stories/${storyId}/archive`}
              className={buttonVariants({ variant: "outline" })}
            >
              Archived Chapters
            </Link>
          )}
          <Link
            href="/stories"
            className={buttonVariants({ variant: "outline" })}
          >
            All stories
          </Link>
          {owner && (
            <ArchiveButton
              storyId={storyId}
              archived={story.status === "archived"}
            />
          )}
          {owner && <DeleteStoryButton storyId={storyId} title={story.title} />}
        </div>
      </div>

      {isGM && (
        <>
          <DeploymentPreflightBadge
            report={buildDeploymentPreflight(story.modelConfig)}
          />
        </>
      )}

      <TurnPanel
        storyId={storyId}
        story={story}
        turn={liveTurn}
        submissions={submissions}
        userId={user.id}
        claimedEntityIds={claimedEntityIds}
        myCharacters={myCharacters}
        isGM={isGM}
        characterActionLabel={turnPrefs.characterActionLabel}
        recentGenerationDurationsMs={recentGenerationDurationsMs}
      />

      <div className="flex flex-col gap-4">
        <h2 className="text-lg font-medium lg:hidden">Chapters</h2>
        {chapters.length === 0 ? (
          <p className="text-muted-foreground">No chapters published yet.</p>
        ) : (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
            <ChapterNav chapters={chapterNavItems} />
            <div className="flex min-w-0 flex-1 flex-col gap-4">
              {[...chapters].reverse().map((chapter) => (
                <Card
                  key={chapter.id}
                  id={`chapter-${chapter.turnNumber}`}
                  data-turn={chapter.turnNumber}
                  className="scroll-mt-24"
                >
                  <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>Chapter {chapter.turnNumber}</CardTitle>
                      {chapter.rolledBackAt !== null && (
                        <Badge variant="secondary">Rolled back</Badge>
                      )}
                      {chapter.hiddenAt !== null && (
                        <Badge variant="destructive">Hidden from members</Badge>
                      )}
                      {chapter.extractionStatus === "pending" ? (
                        <Badge variant="secondary">State update pending</Badge>
                      ) : chapter.extractionStatus === "failed" ? (
                        <Badge variant="destructive">
                          Extraction failed — retrying
                        </Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isGM && (
                        <HideChapterButton
                          storyId={storyId}
                          chapterId={chapter.id}
                          hidden={chapter.hiddenAt !== null}
                        />
                      )}
                      {owner && chapter.rolledBackAt === null && (
                        <RollbackButton
                          storyId={storyId}
                          chapterId={chapter.id}
                        />
                      )}
                      {owner && (
                        <ArchiveChapterButton
                          storyId={storyId}
                          chapterId={chapter.id}
                          turnNumber={chapter.turnNumber}
                        />
                      )}
                    </div>
                  </CardHeader>
                  <CardContent>
                    <VoiceLabRenderButton chapterId={chapter.id} prose={chapter.prose} storyId={storyId} turnNumber={chapter.turnNumber} />
                    <div className="mt-1">
                      <ChapterQuickStatus
                        entities={entities}
                        chapterEntityIds={chapterRelevantEntityIds.get(chapter.id) ?? []}
                      />
                    </div>
                    {chapter.generationDurationMs !== null && (
                      <p className="mb-3 text-xs text-muted-foreground">
                        Written in {formatDuration(chapter.generationDurationMs)}
                      </p>
                    )}
                    <ChapterProse showGmNotes={isGM}>{chapter.prose}</ChapterProse>
                  </CardContent>
                  <CardFooter className="flex-col items-start gap-2">
                    <ReportChapterButton chapterId={chapter.id} />
                    {isGM && (
                      <ChapterEditPanel
                        storyId={storyId}
                        chapterId={chapter.id}
                        turnNumber={chapter.turnNumber}
                        prose={chapter.prose}
                      />
                    )}
                  </CardFooter>
                  {owner && (
                    <CardFooter>
                      <Link
                        href={`/stories/${storyId}/baseline/${chapter.turnNumber}`}
                        className="text-xs text-muted-foreground underline"
                      >
                        Compare to no-state baseline (costs model spend)
                      </Link>
                    </CardFooter>
                  )}
                </Card>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}
