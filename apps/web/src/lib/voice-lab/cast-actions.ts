'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import { requireRole } from '@/lib/engine/membership';
import { addCastMembers, removeCastMembers, type CastChangeResult } from '@/lib/voice-lab/cast';
import { voiceCastRepo } from '@/lib/voice-lab/cast-repo';

/** Add characters to the story's voiced cast. Owner or GM only; writes entity_history. */
export async function addToVoiceCastAction(storyId: string, entityIds: string[]): Promise<CastChangeResult> {
  const user = await requireUser();
  await requireRole(storyId, user.id, ['owner', 'gm']);
  const result = await addCastMembers(voiceCastRepo, storyId, user.id, entityIds);
  revalidatePath(`/stories/${storyId}/voice-lab`);
  return result;
}

/** Remove characters from the voiced cast. Writes a compensating entity_history row; never deletes history. */
export async function removeFromVoiceCastAction(storyId: string, entityIds: string[]): Promise<CastChangeResult> {
  const user = await requireUser();
  await requireRole(storyId, user.id, ['owner', 'gm']);
  const result = await removeCastMembers(voiceCastRepo, storyId, user.id, entityIds);
  revalidatePath(`/stories/${storyId}/voice-lab`);
  return result;
}
