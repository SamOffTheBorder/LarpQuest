import { notFound, redirect } from "next/navigation";
import Link from "next/link";

import { listChapterRelevantEntityIds, listChapters } from "@/lib/engine/chapters";
import { listEntities } from "@/lib/engine/entities";
import { isOwner, listMembers } from "@/lib/engine/membership";
import { StoryNotFoundError } from "@/lib/engine/stories";
import { getLiveTurn, listSubmissionsForTurn } from "@/lib/engine/turns";
import { buildDeploymentPreflight } from "@/lib/ai/deployment-preflight";
import { DeploymentPreflightBadge } from "@/app/stories/[storyId]/deployment-preflight-badge";
import { buttonVariants } from "@/components/ui/button";
import { premiseBlurb, publicPremise } from "@/lib/engine/public-premise";
import { searchQuery } from "@/lib/search/text";
import { illustratorNote } from "@/lib/ai/illustrator-note";
import { loadChapterImages } from "@/app/stories/[storyId]/chapter-images-data";
import { ChapterCard } from "@/app/stories/[storyId]/chapter-card";
import { TurnPanel } from "@/app/stories/[storyId]/turn-panel";
import { turnPanelStory } from "@/app/stories/[storyId]/turn-panel-story";
import { getCreatorEnabled } from "@/lib/engine/profiles";
import { CreatorPanel } from "@/app/stories/[storyId]/creator-panel";
import { loadCreatorPanelData } from "@/app/stories/[storyId]/creator-panel-data";
import { showCreatorPanel } from "@/app/stories/[storyId]/creator-visibility";
import { getServerTurnPrefs } from "@/lib/turn-prefs/get-preferences";
import { loadDicePanelData } from "@/app/stories/[storyId]/dice-panel-data";
import { DiceControls } from "@/app/stories/[storyId]/dice-controls";
import { loadChapterDiceData } from "@/app/stories/[storyId]/chapter-dice-data";
import { getStoryDiceEnabled } from "@/lib/engine/dice-switch";
import {
  getRequestRole,
  getRequestStory,
  getRequestUser,
} from "@/app/stories/[storyId]/story-context";

export default async function StoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ storyId: string }>;
  searchParams: Promise<{ q?: string | string[]; creatorCharacter?: string | string[] }>;
}) {
  const { storyId } = await params;
  const resolvedSearchParams = await searchParams;
  const query = searchQuery(resolvedSearchParams.q);
  // Old search links point at /stories/<id>?q=...#chapter-N. The full reader
  // now lives on the Chapters page; the URL fragment survives the redirect.
  if (query !== "") {
    redirect(`/stories/${storyId}/chapters?q=${encodeURIComponent(query)}`);
  }
  const user = await getRequestUser();

  let story;
  try {
    story = await getRequestStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) {
      notFound();
    }
    throw error;
  }

  const [
    chapters,
    liveTurn,
    owner,
    entities,
    members,
    turnPrefs,
    myRole,
  ] = await Promise.all([
    listChapters(storyId, user.id),
    getLiveTurn(storyId, user.id),
    isOwner(storyId, user.id),
    listEntities(storyId, user.id),
    listMembers(storyId, user.id),
    getServerTurnPrefs(),
    getRequestRole(storyId, user.id),
  ]);

  const claimedEntityIds = entities
    .filter((entity) => entity.controlledBy !== null)
    .map((entity) => entity.id);

  // Play home shows only the latest chapter (ui-redesign D10); listChapters is ascending.
  const latestChapter = chapters.length > 0 ? chapters[chapters.length - 1]! : null;
  const earlierCount = chapters.length > 0 ? chapters.length - 1 : 0;
  const shownChapters = latestChapter === null ? [] : [latestChapter];
  const chapterRelevantEntityIds = await listChapterRelevantEntityIds(
    storyId,
    user.id,
    shownChapters.map((chapter) => chapter.id),
  );

  // Owner and GM share the same story-action authority, so both get the
  // GM sections.
  const isGM = myRole === "owner" || myRole === "gm";

  const blurb = premiseBlurb(publicPremise(story.worldLedger));

  const myCharacters = entities
    .filter((entity) => entity.controlledBy === user.id)
    .map((entity) => ({ id: entity.id, name: entity.name }));

  const submissions =
    liveTurn !== null ? await listSubmissionsForTurn(liveTurn.id, user.id) : [];

  const diceEnabled = await getStoryDiceEnabled(storyId);
  const dicePanelData = liveTurn === null || !diceEnabled ? null : await loadDicePanelData({ storyId, userId: user.id, role: myRole, turn: liveTurn, entities, submissions, members });
  const chapterImages = await loadChapterImages({ storyId, userId: user.id, chapters: shownChapters, canSeeErrors: isGM });
  const chapterDice = diceEnabled ? await loadChapterDiceData({ storyId, userId: user.id, chapters: shownChapters, members }) : new Map<string, never>();

  const creatorPanelData = showCreatorPanel(await getCreatorEnabled(user.id), myRole)
    ? await loadCreatorPanelData({
        storyId,
        userId: user.id,
        role: myRole ?? "spectator",
        members,
        liveTurn,
        myCharacters,
        selectedCharacterId: typeof resolvedSearchParams.creatorCharacter === "string" ? resolvedSearchParams.creatorCharacter : undefined,
      })
    : null;

  const recentGenerationDurationsMs = chapters
    .map((chapter) => chapter.generationDurationMs)
    .filter((duration): duration is number => duration !== null)
    .slice(-5);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 p-4 sm:p-8">
      {isGM && (
        <DeploymentPreflightBadge
          report={buildDeploymentPreflight(story.modelConfig)}
          storyId={storyId}
        />
      )}

      {blurb !== null && (
        <p className="text-sm text-muted-foreground">
          {blurb}{" "}
          <Link href={`/stories/${storyId}/world#canon-plan`} className="underline">
            Premise and story direction
          </Link>
        </p>
      )}

      <TurnPanel
        storyId={storyId}
        story={turnPanelStory(story)}
        turn={liveTurn}
        submissions={submissions}
        userId={user.id}
        claimedEntityIds={claimedEntityIds}
        myCharacters={myCharacters}
        isGM={isGM}
        characterActionLabel={turnPrefs.characterActionLabel}
        recentGenerationDurationsMs={recentGenerationDurationsMs}
        dicePanel={dicePanelData !== null ? <DiceControls key={liveTurn!.id} data={dicePanelData} /> : null}
      />

      {creatorPanelData !== null && <CreatorPanel data={creatorPanelData} />}

      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">Latest chapter</h2>
          <Link
            href={`/stories/${storyId}/chapters`}
            className={buttonVariants({ variant: "outline" })}
          >
            {earlierCount > 0 ? `All chapters (${earlierCount} earlier)` : "All chapters"}
          </Link>
        </div>
        {latestChapter === null ? (
          <p className="text-muted-foreground">No chapters published yet.</p>
        ) : (
          <ChapterCard
            storyId={storyId}
            chapter={latestChapter}
            isGM={isGM}
            owner={owner}
            entities={entities}
            chapterEntityIds={chapterRelevantEntityIds.get(latestChapter.id) ?? []}
            diceRolls={chapterDice.get(latestChapter.id)}
            images={chapterImages.get(latestChapter.id) ?? []}
            imagesStartOpen
            imageNote={isGM ? illustratorNote(story.modelConfig) : undefined}
            illustrationEnabled={story.illustrationEnabled}
          />
        )}
      </div>
    </main>
  );
}
