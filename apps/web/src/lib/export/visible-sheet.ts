import 'server-only';

import { EntityNotFoundError, getEntity } from '@/lib/engine/entities';
import { isMember, NotAMemberError } from '@/lib/engine/membership';
import { getStory, StoryNotFoundError } from '@/lib/engine/stories';
import { getUniverseVersion } from '@/lib/engine/universes';
import type { EntitySchema } from '@/lib/engine/schema';
import { orderSheetFields, type VisibleSheet } from '@/lib/export/character-sheet';

/**
 * The single server-side gate for the character-sheet export.
 *
 * Visibility is decided here from the caller's own session (`userId` comes
 * from `requireUserForApi()`, never from a request flag). The membership check
 * runs first, before any entity data is read with elevated access. Reads then
 * use the same service-role helpers as the entity page (`getEntity`,
 * `getStory`), so export and page share one access path. Each helper re-checks
 * membership itself.
 *
 * Deviation from the spec ("user-scoped client so RLS decides"): the
 * `authenticated` role cannot execute `is_story_member`, so the table policies
 * fail for user-scoped reads. Slice 4 (private sections) is expected to move
 * this to a SECURITY DEFINER path.
 *
 * A non-member, a missing entity and an entity from another story all return
 * null, which the route turns into the same 404.
 */
export async function getVisibleSheet(
  storyId: string,
  entityId: string,
  userId: string,
): Promise<VisibleSheet | null> {
  if (!(await isMember(storyId, userId))) return null;

  try {
    const entity = await getEntity(entityId, userId);
    if (entity.storyId !== storyId) return null;

    const story = await getStory(storyId, userId);

    let entitySchema: EntitySchema | null = null;
    if (story.universeId !== null && story.universeVersion !== null) {
      entitySchema = (await getUniverseVersion(story.universeId, story.universeVersion)).entitySchema;
    }

    return {
      entityId: entity.id,
      storyId: entity.storyId,
      name: entity.name,
      entityType: entity.type,
      status: entity.status,
      storyTitle: story.title,
      fields: orderSheetFields(entity.data as Record<string, unknown>, entity.type, entitySchema),
      privateFields: [],
    };
  } catch (error) {
    if (
      error instanceof EntityNotFoundError ||
      error instanceof NotAMemberError ||
      error instanceof StoryNotFoundError
    ) {
      return null;
    }
    throw error;
  }
}
