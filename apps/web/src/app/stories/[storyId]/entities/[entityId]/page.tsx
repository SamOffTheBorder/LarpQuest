import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { EntityNotFoundError, getEntity } from '@/lib/engine/entities';
import { isCharacterType } from '@/lib/engine/character-refs';
import { listEntityImages } from '@/lib/engine/entity-images';
import { holdsRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { canSaveEntityToLibrary } from '@/lib/profile/story-copy';
import { getUniverseVersion } from '@/lib/engine/universes';
import { listFreeModels } from '@/lib/ai/openrouter-models';
import { listLocalModels } from '@/lib/ai/ollama-models';
import { previewModel } from '@/lib/ai/roles';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SaveToLibraryButton } from '@/app/stories/[storyId]/entities/library-buttons';
import { EditFieldForm } from '@/app/stories/[storyId]/entities/[entityId]/edit-field-form';
import { ExportSheetButton } from '@/app/stories/[storyId]/entities/[entityId]/export-sheet-button';
import { EntityStateView } from '@/app/stories/[storyId]/entities/[entityId]/entity-state-view';
import { ReferenceImages } from '@/app/stories/[storyId]/entities/[entityId]/reference-images';
import { CharacterAiAssistant } from '@/app/stories/[storyId]/entities/[entityId]/character-ai-assistant';
import { EntityNameForm } from '@/app/stories/[storyId]/entities/[entityId]/entity-name-form';
import { CharacterStoryPreset } from '@/app/stories/[storyId]/entities/[entityId]/character-story-preset';
import { EditSchemaEntityForm } from '@/app/stories/[storyId]/entities/entity-fields/edit-schema-entity-form';

export default async function EntityPage({
  params,
}: {
  params: Promise<{ storyId: string; entityId: string }>;
}) {
  const { storyId, entityId } = await params;
  const user = await requireUser();

  let entity;
  try {
    entity = await getEntity(entityId, user.id);
  } catch (error) {
    if (error instanceof EntityNotFoundError) {
      notFound();
    }
    throw error;
  }

  if (entity.storyId !== storyId) {
    notFound();
  }

  // Same rule as the upload action and the loader (isCharacterType).
  const isCharacter = isCharacterType(entity.type);
  const story = await getStory(storyId, user.id);
  const [universeVersion, canRoll, canSaveToLibrary, images, freeModels, localModels] = await Promise.all([
    story.universeId !== null && story.universeVersion !== null
      ? getUniverseVersion(story.universeId, story.universeVersion)
      : Promise.resolve(null),
    holdsRole(storyId, user.id, ['owner', 'gm']),
    // Same rule the server action enforces: any story member.
    isCharacter ? canSaveEntityToLibrary(storyId, user.id) : Promise.resolve(false),
    listEntityImages(entityId, storyId, user.id),
    listFreeModels(),
    listLocalModels(),
  ]);

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">{entity.name}</h1>
          <p className="text-sm text-muted-foreground">{entity.type}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canSaveToLibrary && <SaveToLibraryButton storyId={storyId} entityId={entityId} />}
          <ExportSheetButton storyId={storyId} entityId={entityId} />
          <Link href={`/stories/${storyId}/entities`} className={buttonVariants({ variant: 'outline' })}>
            Back to entities
          </Link>
        </div>
        </div>
        <EntityNameForm storyId={storyId} entityId={entityId} name={entity.name} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Current state</CardTitle>
        </CardHeader>
        <CardContent>
          <EntityStateView
            data={entity.data}
            entityType={entity.type}
            entitySchema={universeVersion !== null ? universeVersion.entitySchema : null}
          />
        </CardContent>
      </Card>

      {isCharacter && (
        <Card><CardHeader><CardTitle className="text-base">Build this character</CardTitle></CardHeader><CardContent className="flex flex-col gap-4"><CharacterStoryPreset entitySchema={universeVersion?.entitySchema ?? null} entityType={entity.type} />{previewModel('character_designer', story.modelConfig).message && <p role="alert">{previewModel('character_designer', story.modelConfig).message}</p>}<CharacterAiAssistant storyId={storyId} entityId={entityId} freeModels={freeModels} localModels={localModels} effectiveModel={previewModel('character_designer', story.modelConfig).model} savedDraft={entity.data.character_draft} /></CardContent></Card>
      )}

      {isCharacter && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reference images</CardTitle>
          </CardHeader>
          <CardContent>
            <ReferenceImages
              storyId={storyId}
              entityId={entityId}
              images={images}
              currentUserId={user.id}
              canModerate={canRoll}
            />
          </CardContent>
        </Card>
      )}

      {universeVersion !== null ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Edit</CardTitle>
          </CardHeader>
          <CardContent>
            <EditSchemaEntityForm
              storyId={storyId}
              entityId={entityId}
              entitySchema={universeVersion.entitySchema}
              entityType={entity.type}
              data={entity.data}
              canRoll={canRoll}
            />
          </CardContent>
        </Card>
      ) : (
        <EditFieldForm storyId={storyId} entityId={entityId} />
      )}
    </main>
  );
}
