import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { listEntities } from '@/lib/engine/entities';
import { listMembers } from '@/lib/engine/membership';
import { fallbackName } from '@/lib/engine/profiles';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { getUniverseVersion } from '@/lib/engine/universes';
import { mergeTypeOptions } from '@/app/stories/[storyId]/entities/entity-filter';
import { EntityBrowser } from '@/app/stories/[storyId]/entities/entity-browser';
import { EntityCreationPicker } from '@/app/stories/[storyId]/entities/entity-creation-picker';
import { UseLibraryCharacterButton } from '@/app/stories/[storyId]/entities/library-buttons';
import { listProfileCharacters } from '@/lib/profile/characters';
import { createClient } from '@/lib/supabase/server';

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

  // Same roles as importLibraryCharacter; spectators never get the button.
  const canCreateCharacter = members.some((member) => member.userId === user.id && member.role !== 'spectator');
  const libraryChoices = canCreateCharacter
    ? (await listProfileCharacters(await createClient(), user.id)).map((c) => ({ id: c.id, name: c.name }))
    : [];

  const typeOptions = mergeTypeOptions(
    universeVersion !== null
      ? Object.entries(universeVersion.entitySchema.entity_types).map(([value, definition]) => ({
          value,
          label: definition.label,
        }))
      : [],
    entities,
  );

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl font-semibold sm:text-2xl">Cast</h1>
        <div className="flex items-center gap-2">
          {canCreateCharacter && <UseLibraryCharacterButton storyId={storyId} characters={libraryChoices} />}
          <EntityCreationPicker
            storyId={storyId}
            entitySchema={universeVersion?.entitySchema ?? null}
            canRoll={canAssign}
          />
        </div>
      </div>

      <EntityBrowser
        storyId={storyId}
        entities={entities.map((entity) => ({
          id: entity.id,
          type: entity.type,
          name: entity.name,
          status: entity.status,
          controlledBy: entity.controlledBy,
        }))}
        typeOptions={typeOptions}
        currentUserId={user.id}
        members={assignable}
        canAssign={canAssign}
      />
    </main>
  );
}
