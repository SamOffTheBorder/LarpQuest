import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { listEntities } from '@/lib/engine/entities';
import { listMembers } from '@/lib/engine/membership';
import { fallbackName } from '@/lib/engine/profiles';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { getUniverseVersion } from '@/lib/engine/universes';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { AssignControl } from '@/app/stories/[storyId]/entities/assign-control';
import { EntityCreationPicker } from '@/app/stories/[storyId]/entities/entity-creation-picker';

export default async function EntitiesPage({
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

  const [entities, members] = await Promise.all([
    listEntities(storyId, user.id),
    listMembers(storyId, user.id),
  ]);

  const canAssign = members.some(
    (member) => member.userId === user.id && (member.role === 'owner' || member.role === 'gm'),
  );

  // Spectators are excluded: they watch, they do not hold characters.
  const assignable = members
    .filter((member) => member.role !== 'spectator')
    .map((member) => ({
      userId: member.userId,
      label: member.username ?? fallbackName(member.userId),
    }));

  // A pinned universe gets the dynamic schema-driven form, one per entity
  // type; an unpinned (Phase 1) story keeps the freeform type+data form.
  const universeVersion =
    story.universeId !== null && story.universeVersion !== null
      ? await getUniverseVersion(story.universeId, story.universeVersion)
      : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold sm:text-2xl">Entities</h1>
        <Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>
          Back to story
        </Link>
      </div>

      <EntityCreationPicker
        storyId={storyId}
        entitySchema={universeVersion?.entitySchema ?? null}
        canRoll={canAssign}
      />

      <div className="grid gap-4 md:grid-cols-2">
        {entities.length === 0 ? (
          <p className="text-muted-foreground">No entities yet.</p>
        ) : (
          entities.map((entity) => (
            <Link key={entity.id} href={`/stories/${storyId}/entities/${entity.id}`} className="h-full">
              <Card className="transition-colors hover:bg-muted/50">
                <CardHeader className="flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle>{entity.name}</CardTitle>
                    <p className="text-sm text-muted-foreground">{entity.type}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {entity.status !== 'active' && <Badge variant="secondary">{entity.status}</Badge>}
                    <AssignControl
                      storyId={storyId}
                      entityId={entity.id}
                      controlledBy={entity.controlledBy}
                      currentUserId={user.id}
                      members={assignable}
                      canAssign={canAssign}
                    />
                  </div>
                </CardHeader>
              </Card>
            </Link>
          ))
        )}
      </div>
    </main>
  );
}
