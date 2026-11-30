import Link from "next/link";

import type { Chapter } from "@/lib/engine/chapters";
import type { Entity } from "@/lib/engine/entities";
import { ArchiveChapterButton } from "@/app/stories/[storyId]/archive-chapter-button";
import type { IllustratorNote } from "@/lib/ai/illustrator-note";
import { ChapterImages } from "@/app/stories/[storyId]/chapter-images";
import { isAutoGenerating } from "@/app/stories/[storyId]/auto-images";
import type { ChapterImageView } from "@/app/stories/[storyId]/chapter-images-data";
import { ChapterEditPanel } from "@/app/stories/[storyId]/chapter-edit-panel";
import { ChapterQuickStatus } from "@/app/stories/[storyId]/chapter-quick-status";
import { HideChapterButton } from "@/app/stories/[storyId]/hide-chapter-button";
import { ReportChapterButton } from "@/app/stories/[storyId]/report-chapter-button";
import { RollbackButton } from "@/app/stories/[storyId]/rollback-button";
import { VoiceLabRenderButton } from "@/app/stories/[storyId]/voice-lab-render-controls";
import { ChapterProse } from "@/components/chapter-prose";
import { DiceRollLog } from "@/components/dice-roll-log";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

type DiceRolls = Parameters<typeof DiceRollLog>[0]["rolls"];

/** One published chapter with its role-gated controls. Shared by the Play home (latest) and the Chapters page. */
export function ChapterCard({
  storyId,
  chapter,
  isGM,
  owner,
  entities,
  chapterEntityIds,
  diceRolls,
  images = [],
  imagesStartOpen = false,
  imageNote,
  illustrationEnabled = false,
}: {
  illustrationEnabled?: boolean;
  storyId: string;
  chapter: Chapter;
  isGM: boolean;
  owner: boolean;
  entities: Entity[];
  chapterEntityIds: string[];
  diceRolls: DiceRolls | undefined;
  images?: readonly ChapterImageView[];
  imagesStartOpen?: boolean;
  imageNote?: IllustratorNote | undefined;
}) {
  return (
    <Card
      id={`chapter-${chapter.turnNumber}`}
      data-turn={chapter.turnNumber}
      className="scroll-mt-24"
    >
      <CardHeader className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle>Chapter {chapter.turnNumber}</CardTitle>
          {chapter.rolledBackAt !== null && <Badge variant="secondary">Rolled back</Badge>}
          {chapter.hiddenAt !== null && (
            <Badge variant="destructive">Hidden from members</Badge>
          )}
          {chapter.extractionStatus === "pending" ? (
            <Badge variant="secondary">State update pending</Badge>
          ) : chapter.extractionStatus === "failed" ? (
            <Badge variant="destructive">Extraction failed — retrying</Badge>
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
            <RollbackButton storyId={storyId} chapterId={chapter.id} />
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
        {/* Owner/GM only: the button's props are serialized to the browser, and
            chapter.prose still carries the GM notes. */}
        {isGM && (
          <VoiceLabRenderButton
            chapterId={chapter.id}
            prose={chapter.prose}
            storyId={storyId}
            turnNumber={chapter.turnNumber}
          />
        )}
        <div className="mt-1">
          <ChapterQuickStatus entities={entities} chapterEntityIds={chapterEntityIds} />
        </div>
        {chapter.generationDurationMs !== null && (
          <p className="mb-3 text-xs text-muted-foreground">
            Written in {formatDuration(chapter.generationDurationMs)}
          </p>
        )}
        <div className={images.length > 0 || isGM ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6' : undefined}>
          <div className="min-w-0">
            <ChapterProse showGmNotes={isGM}>{chapter.prose}</ChapterProse>
            {diceRolls !== undefined && <DiceRollLog rolls={diceRolls} />}
          </div>
          <ChapterImages
            storyId={storyId}
            chapterId={chapter.id}
            images={images}
            startOpen={imagesStartOpen}
            isGM={isGM}
            imageNote={isGM ? imageNote : undefined}
            autoGenerating={isAutoGenerating({ illustrationEnabled, imageCount: images.length, publishedAt: chapter.publishedAt })}
          />
        </div>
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
  );
}

function formatDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1_000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}
