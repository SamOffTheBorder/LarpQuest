import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { isOwner, listMembers } from '@/lib/engine/membership';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { listWorldAdvisorRequests } from '@/lib/engine/world-advisor';
import { getArcPlan, getArcPlanDraft } from '@/lib/engine/world-authoring';
import { listStoryPlanEdits } from '@/lib/engine/story-plan-history';
import { PlanHistory } from '@/app/stories/[storyId]/world/plan-history';
import { WorldAdvisorPanel } from '@/app/stories/[storyId]/world/world-advisor-panel';
import { CanonFactForm } from '@/app/stories/[storyId]/world/canon-fact-form';
import { ArcPlanEditor, ArcPlanView, ArmedBeatsPanel } from '@/app/stories/[storyId]/world/arc-plan';
import { SchemaEditor } from '@/app/stories/[storyId]/world/schema-editor';
import { publicPremise } from '@/lib/engine/public-premise';
import { rawPremiseSections } from '@/lib/engine/premise-sections';
import { PremiseCard } from '@/app/stories/[storyId]/world/premise-card';
import { PremiseEditor } from '@/app/stories/[storyId]/world/premise-editor';
import { getUniverseVersion } from '@/lib/engine/universes';
import { previewModel } from '@/lib/ai/roles';

export default async function WorldPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUser();

  let story;
  try {
    story = await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) notFound();
    throw error;
  }

  const [requests, members, owner, arcPlan, arcPlanDraft] = await Promise.all([
    listWorldAdvisorRequests(storyId, user.id),
    listMembers(storyId, user.id),
    isOwner(storyId, user.id),
    getArcPlan(storyId, user.id),
    getArcPlanDraft(storyId, user.id).catch(() => null),
  ]);
  const isGM = owner || members.some((member) => member.userId === user.id && member.role === 'gm');
  const premise = publicPremise(story.worldLedger);
  // GM-only: premise and arc plan hold GM-private text, so a player's page never queries this.
  let planEdits: Awaited<ReturnType<typeof listStoryPlanEdits>> = [];
  let historyUnavailable = false;
  if (isGM) {
    try {
      planEdits = await listStoryPlanEdits(storyId, user.id);
    } catch {
      historyUnavailable = true;
    }
  }

  // Entity types come from the pinned universe version, so the editor offers
  // exactly the types this world defines and never a hardcoded list.
  const universeVersion =
    story.universeId !== null && story.universeVersion !== null
      ? await getUniverseVersion(story.universeId, story.universeVersion).catch(() => null)
      : null;
  const entityTypes = Object.keys(universeVersion?.entitySchema.entity_types ?? {});

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 p-4 sm:p-6">
      <div className="flex flex-col gap-2">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">World</h1>
          <p className="text-sm text-muted-foreground">Consult the pinned universe and the story&apos;s current state.</p>
        </div>
        <nav aria-label="On this page" className="flex gap-4 text-sm">
          <a href="#canon-plan" className="underline underline-offset-4">Canon &amp; plan</a>
          {isGM && (
            <a href="#author" className="underline underline-offset-4">Author</a>
          )}
        </nav>
      </div>

      <section id="canon-plan" className="flex scroll-mt-4 flex-col gap-6">
        <h2 className="text-lg font-semibold">Canon &amp; plan</h2>
        <PremiseCard premise={premise} storyTitle={story.title} isGM={isGM} />
        <ArcPlanView plan={arcPlan} />
        <WorldAdvisorPanel storyId={storyId} requests={requests} isGM={isGM} />
      </section>

      {isGM && (
        <section id="author" className="flex scroll-mt-4 flex-col gap-6">
          <h2 className="text-lg font-semibold">Author</h2>
          <PremiseEditor
            storyId={storyId}
            values={rawPremiseSections(story.worldLedger)}
          />
          <CanonFactForm storyId={storyId} />
          {entityTypes.length > 0 && (
            <>
            {previewModel('world_builder', story.modelConfig).message && <p role="alert">{previewModel('world_builder', story.modelConfig).message}</p>}
            <SchemaEditor
              storyId={storyId}
              entityTypes={entityTypes}
              effectiveModel={previewModel('world_builder', story.modelConfig).model}
            />
            </>
          )}
          {arcPlanDraft !== null && arcPlan.length === 0 && (
            <p className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
              A starter arc plan was drafted from this story&apos;s premise hooks. Use{' '}
              <strong>Edit with AI</strong> or edit the arcs below, then <strong>Save arc plan</strong>{' '}
              to make it live — nothing is driving the narrator until you do.
            </p>
          )}
          <ArmedBeatsPanel storyId={storyId} plan={arcPlan} />
          <ArcPlanEditor
            storyId={storyId}
            plan={arcPlan.length > 0 ? arcPlan : (arcPlanDraft ?? [])}
          />
          {historyUnavailable ? (
            <p className="text-sm text-muted-foreground">History unavailable.</p>
          ) : (
            <PlanHistory edits={planEdits} />
          )}
        </section>
      )}
    </main>
  );
}
