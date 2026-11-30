'use server';

import { revalidatePath } from 'next/cache';

import { requireUser } from '@/lib/auth';
import { isUuid as isLibraryUuid } from '@/lib/engine/character-refs';
import { InsufficientRoleError } from '@/lib/engine/membership';
import { ProfileLibraryError, ProfileLibraryLimitError } from '@/lib/profile/characters';
import { importLibraryCharacter, saveEntityToLibrary, type SkippedKey } from '@/lib/profile/story-copy';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';

export type LibraryUseResult =
  | {
      status: 'ok';
      message: string;
      entityId: string;
      copiedKeys: string[];
      skippedKeys: SkippedKey[];
      imagesFailed: string[];
    }
  | { status: 'error'; message: string };

export type LibrarySaveResult =
  | { status: 'ok'; message: string; skippedKeys: SkippedKey[]; imagesSkipped: string[] }
  | { status: 'error'; message: string };

function describe(error: unknown): string {
  if (error instanceof ProfileLibraryError || error instanceof ProfileLibraryLimitError) return error.message;
  if (error instanceof InsufficientRoleError) {
    return "Only the story owner, a GM or the character's player can save it to a library.";
  }
  if (error instanceof Error && /not a member|insufficient/i.test(error.message)) {
    return 'You do not have access to this story.';
  }
  return 'Something went wrong and nothing was changed. Try again in a moment.';
}

/** Library to story (design D7). The identity is always the signed-in user. */
export async function useLibraryCharacterInStory(
  storyId: string,
  libraryCharacterId: string,
  targetType?: string,
): Promise<LibraryUseResult> {
  const user = await requireUser();
  if (!isLibraryUuid(storyId) || !isLibraryUuid(libraryCharacterId)) {
    return { status: 'error', message: 'That request was not valid. Reload the page and try again.' };
  }
  try {
    const db = await createClient();
    const result = await importLibraryCharacter(
      { db, service: createServiceRoleClient() },
      storyId,
      user.id,
      libraryCharacterId,
      targetType,
    );
    revalidatePath(`/stories/${storyId}/entities`);
    return {
      status: 'ok',
      message: 'Character added to the story.',
      entityId: result.entityId,
      copiedKeys: result.copiedKeys,
      skippedKeys: result.skippedKeys,
      imagesFailed: result.imagesFailed,
    };
  } catch (error) {
    return { status: 'error', message: describe(error) };
  }
}

/** Story to library (design D8). Never alters the story entity or its history. */
export async function saveCharacterToLibrary(storyId: string, entityId: string): Promise<LibrarySaveResult> {
  const user = await requireUser();
  if (!isLibraryUuid(storyId) || !isLibraryUuid(entityId)) {
    return { status: 'error', message: 'That request was not valid. Reload the page and try again.' };
  }
  try {
    const libraryDb = await createClient();
    const service = createServiceRoleClient();
    // Story rows are read with the service role: saveEntityToLibrary checks membership first, and the
    // entity read policies call is_story_member, which logged-in users cannot execute.
    const result = await saveEntityToLibrary(
      { db: service, libraryDb, service },
      storyId,
      entityId,
      user.id,
    );
    revalidatePath('/settings/characters');
    return {
      status: 'ok',
      message: `Saved ${result.name} to your library.`,
      skippedKeys: result.skippedKeys,
      imagesSkipped: result.imagesSkipped,
    };
  } catch (error) {
    return { status: 'error', message: describe(error) };
  }
}
