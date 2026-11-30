import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { illustratorNote } from '@/lib/ai/illustrator-note';
import { listFreeModels } from '@/lib/ai/openrouter-models';
import { listLocalModels } from '@/lib/ai/ollama-models';
import { CONFIGURABLE_TEXT_ROLES, isAgyModel, isClaudeCodeModel, previewModel } from '@/lib/ai/roles';
import { InsufficientRoleError, isOwner, requireRole } from '@/lib/engine/membership';
import { StoryNotFoundError, getStory, getStoryDiceSettings, DICE_HIDDEN_AUDIENCES } from '@/lib/engine/stories';
import { DiceSettings } from '@/app/stories/[storyId]/dice-settings';
import { DiceSwitch } from '@/app/stories/[storyId]/dice-switch';
import { getStoryDiceEnabled } from '@/lib/engine/dice-switch';
import { diceModelOptions } from '@/app/stories/[storyId]/dice-settings-data';
import { ChapterFormatSettings } from '@/app/stories/[storyId]/chapter-format-settings';
import { ModelSettings } from '@/app/stories/[storyId]/model-settings';
import { IllustrationSwitch } from '@/app/stories/[storyId]/illustration-switch';
import { PlayRules } from '@/app/stories/[storyId]/play-rules';
import { VoiceLabRenderSettings } from '@/app/stories/[storyId]/voice-lab-render-controls';
import { TalkativenessSettings } from '@/app/stories/[storyId]/talkativeness-settings';
import { ArchiveButton } from '@/app/stories/[storyId]/archive-button';
import { DeleteStoryButton } from '@/app/stories/[storyId]/delete-story-button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { OpenDetailsOnHash } from '@/app/stories/[storyId]/open-details-on-hash';
import { StoryTitleForm } from '@/app/stories/[storyId]/story-title-form';

export default async function StorySettingsPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUser();
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const story = await getStory(storyId, user.id);
    const usesClaude = story.modelConfig && [...CONFIGURABLE_TEXT_ROLES, 'premise' as const].some((role) => isClaudeCodeModel(previewModel(role, story.modelConfig).model));
    const claudeHealth = usesClaude ? await (async () => {
      const { buildDeploymentPreflight, checkClaudeBridgeHealth } = await import('@/lib/ai/deployment-preflight');
      return checkClaudeBridgeHealth(buildDeploymentPreflight(story.modelConfig));
    })() : undefined;
    const illustratorUsesAgy = story.modelConfig !== null && story.modelConfig !== undefined && isAgyModel(previewModel('illustrator', story.modelConfig).model);
    const agyHealth = illustratorUsesAgy ? await (await import('@/lib/ai/deployment-preflight')).checkAgyBridgeHealth() : undefined;
    const diceEnabled = await getStoryDiceEnabled(storyId);
    const [freeModels, localModels, diceSettings, owner] = await Promise.all([listFreeModels(), listLocalModels(), diceEnabled ? getStoryDiceSettings(storyId, user.id) : Promise.resolve(null), isOwner(storyId, user.id)]);
    return (
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
        <OpenDetailsOnHash />
        <div className="flex flex-col gap-2">
          <div><h1 className="text-2xl font-semibold">Story settings</h1><p className="text-sm text-muted-foreground">{story.title}</p></div>
          <nav aria-label="On this page" className="flex flex-wrap gap-4 text-sm">
            <a href="#play" className="underline underline-offset-4">Play</a>
            <a href="#models" className="underline underline-offset-4">Models</a>
            <a href="#voice" className="underline underline-offset-4">Voice</a>
            {owner && <a href="#danger-zone" className="underline underline-offset-4">Danger zone</a>}
          </nav>
        </div>
        <details id="play" open className="scroll-mt-4">
          <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Play</h2></summary>
          <div className="mt-4 flex flex-col gap-6">
            <StoryTitleForm storyId={storyId} title={story.title} />
            <DiceSwitch storyId={storyId} enabled={diceEnabled} />
            {diceEnabled && diceSettings !== null && <DiceSettings key={crypto.randomUUID()} storyId={storyId} settings={diceSettings} models={diceModelOptions()} audiences={[...DICE_HIDDEN_AUDIENCES]} />}
            <ChapterFormatSettings storyId={storyId} chapterFormat={story.chapterFormat} />
            <TalkativenessSettings storyId={storyId} value={story.talkativeness} />
            <IllustrationSwitch
              storyId={storyId}
              enabled={story.illustrationEnabled}
              imageStyle={story.imageStyle}
              imageNote={illustratorNote(story.modelConfig)}
              bridgeStep={agyHealth && !agyHealth.available ? agyHealth.step : undefined}
            />
            <PlayRules
              storyId={storyId}
              combatPause={story.combatPause}
              resourceRegen={story.resourceRegen}
            />
          </div>
        </details>
        <details id="models" open className="scroll-mt-4">
          <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Models</h2></summary>
          <div className="mt-4">
            <ModelSettings
              storyId={storyId}
              modelConfig={story.modelConfig}
              freeModels={freeModels}
              localModels={localModels}
              claudeUnavailableStep={claudeHealth && !claudeHealth.available ? claudeHealth.step : undefined}
            />
          </div>
        </details>
        <details id="voice" open className="scroll-mt-4">
          <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Voice</h2></summary>
          <div className="mt-4">
            <VoiceLabRenderSettings />
          </div>
        </details>
        {owner && (
          <details id="danger-zone" open className="scroll-mt-4">
            <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Danger zone</h2></summary>
            <Card className="mt-4 border-destructive/40">
              <CardHeader>
                <CardDescription>Owner only. Archiving hides the story from play; deleting removes it for good.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2">
                <ArchiveButton storyId={storyId} archived={story.status === 'archived'} />
                <DeleteStoryButton storyId={storyId} title={story.title} />
              </CardContent>
            </Card>
          </details>
        )}
      </main>
    );
  } catch (error) {
    if (error instanceof StoryNotFoundError || error instanceof InsufficientRoleError) notFound();
    throw error;
  }
}
