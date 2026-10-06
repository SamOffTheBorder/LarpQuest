import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { listFreeModels } from '@/lib/ai/openrouter-models';
import { listLocalModels } from '@/lib/ai/ollama-models';
import { InsufficientRoleError, requireRole } from '@/lib/engine/membership';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { ChapterFormatSettings } from '@/app/stories/[storyId]/chapter-format-settings';
import { ModelSettings } from '@/app/stories/[storyId]/model-settings';
import { PlayRules } from '@/app/stories/[storyId]/play-rules';
import { VoiceLabRenderSettings } from '@/app/stories/[storyId]/voice-lab-render-controls';
import { TalkativenessSettings } from '@/app/stories/[storyId]/talkativeness-settings';
import { StoryTitleForm } from '@/app/stories/[storyId]/story-title-form';
import { buttonVariants } from '@/components/ui/button';

export default async function StorySettingsPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUser();
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const story = await getStory(storyId, user.id);
    const [freeModels, localModels] = await Promise.all([listFreeModels(), listLocalModels()]);
    return (
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <div><h1 className="text-2xl font-semibold">Story settings</h1><p className="text-sm text-muted-foreground">{story.title}</p></div>
          <Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>Back to story</Link>
        </div>
        <StoryTitleForm storyId={storyId} title={story.title} />
        <ChapterFormatSettings storyId={storyId} chapterFormat={story.chapterFormat} />
        <VoiceLabRenderSettings />
        <TalkativenessSettings storyId={storyId} value={story.talkativeness} />
        <PlayRules
          storyId={storyId}
          combatPause={story.combatPause}
          resourceRegen={story.resourceRegen}
        />
        <ModelSettings
          storyId={storyId}
          modelConfig={story.modelConfig}
          freeModels={freeModels}
          localModels={localModels}
        />
      </main>
    );
  } catch (error) {
    if (error instanceof StoryNotFoundError || error instanceof InsufficientRoleError) notFound();
    throw error;
  }
}
