import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { isOwner, listMembers } from '@/lib/engine/membership';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { listWorldAdvisorRequests } from '@/lib/engine/world-advisor';
import { getArcPlan } from '@/lib/engine/world-authoring';
import { buttonVariants } from '@/components/ui/button';
import { WorldAdvisorPanel } from '@/app/stories/[storyId]/world/world-advisor-panel';
import { CanonFactForm } from '@/app/stories/[storyId]/world/canon-fact-form';
import { ArcPlanEditor, ArcPlanView } from '@/app/stories/[storyId]/world/arc-plan';

export default async function WorldPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUser();

  try {
    await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) notFound();
    throw error;
  }

  const [requests, members, owner, arcPlan] = await Promise.all([
    listWorldAdvisorRequests(storyId, user.id),
    listMembers(storyId, user.id),
    isOwner(storyId, user.id),
    getArcPlan(storyId, user.id),
  ]);
  const isGM = owner || members.some((member) => member.userId === user.id && member.role === 'gm');

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">World</h1>
          <p className="text-sm text-muted-foreground">Consult the pinned universe and the story&apos;s current state.</p>
        </div>
        <Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>Back to story</Link>
      </div>
      {isGM && (
        <div className="flex flex-col gap-6">
          <CanonFactForm storyId={storyId} />
          <ArcPlanEditor storyId={storyId} plan={arcPlan} />
        </div>
      )}
      {!isGM && <ArcPlanView plan={arcPlan} />}
      <WorldAdvisorPanel storyId={storyId} requests={requests} isGM={isGM} />
    </main>
  );
}
