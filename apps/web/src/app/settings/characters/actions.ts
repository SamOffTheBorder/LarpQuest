'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { parseForm, idShape } from '@/app/stories/[storyId]/creator-form';
import { requireUser } from '@/lib/auth';
import { BASE_FIELD_KEYS } from '@/lib/engine/base-fields';
import {
  MAX_BASE_FIELD_LENGTH,
  MAX_NAME_LENGTH,
  ProfileLibraryError,
  ProfileLibraryLimitError,
  addProfileCharacterImage,
  createProfileCharacter,
  deleteProfileCharacter,
  removeProfileCharacterImage,
  updateProfileCharacter,
} from '@/lib/profile/characters';
import { createClient } from '@/lib/supabase/server';

export type LibraryActionResult = { status: 'ok' | 'error'; message: string; characterId?: string };

const BAD_REQUEST: LibraryActionResult = {
  status: 'error',
  message: 'That request was not valid. Reload the page and try again.',
};

// Every field is plain text; the identity is always the signed-in user.
const fieldShape = Object.fromEntries(
  BASE_FIELD_KEYS.map((key) => [key, z.string().max(MAX_BASE_FIELD_LENGTH).optional()]),
) as Record<string, z.ZodOptional<z.ZodString>>;

const createSchema = z.strictObject({ name: z.string().max(MAX_NAME_LENGTH), ...fieldShape });
const updateSchema = z.strictObject({ id: idShape, name: z.string().max(MAX_NAME_LENGTH), ...fieldShape });
const idSchema = z.strictObject({ id: idShape });

function split(parsed: Record<string, unknown>): { name: string; data: Record<string, string> } {
  const data: Record<string, string> = {};
  for (const key of BASE_FIELD_KEYS) {
    const value = parsed[key];
    if (typeof value === 'string') data[key] = value;
  }
  return { name: String(parsed.name ?? ''), data };
}

function failure(error: unknown): LibraryActionResult {
  if (error instanceof ProfileLibraryLimitError || error instanceof ProfileLibraryError) {
    return { status: 'error', message: error.message };
  }
  if (error instanceof z.ZodError) {
    return { status: 'error', message: error.issues[0]?.message ?? 'Check the name and fields.' };
  }
  return { status: 'error', message: 'Something went wrong and nothing was changed. Try again in a moment.' };
}

export async function createLibraryCharacterAction(formData: FormData): Promise<LibraryActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, createSchema);
  if (parsed === null) return BAD_REQUEST;
  try {
    const db = await createClient();
    const created = await createProfileCharacter(db, user.id, split(parsed));
    revalidatePath('/settings/characters');
    return { status: 'ok', message: `Added ${created.name}.`, characterId: created.id };
  } catch (error) {
    return failure(error);
  }
}

export async function updateLibraryCharacterAction(formData: FormData): Promise<LibraryActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, updateSchema);
  if (parsed === null) return BAD_REQUEST;
  try {
    const db = await createClient();
    await updateProfileCharacter(db, user.id, parsed.id, split(parsed));
    revalidatePath('/settings/characters');
    return { status: 'ok', message: 'Saved.', characterId: parsed.id };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteLibraryCharacterAction(formData: FormData): Promise<LibraryActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, idSchema);
  if (parsed === null) return BAD_REQUEST;
  try {
    const db = await createClient();
    await deleteProfileCharacter(db, user.id, parsed.id);
    revalidatePath('/settings/characters');
    return { status: 'ok', message: 'Deleted.' };
  } catch (error) {
    return failure(error);
  }
}

/** The file field is read directly (parseForm rejects files); the id is still validated. */
export async function addLibraryImageAction(formData: FormData): Promise<LibraryActionResult> {
  const user = await requireUser();
  const id = idShape.safeParse(formData.get('id'));
  const file = formData.get('file');
  if (!id.success || !(file instanceof File)) return BAD_REQUEST;
  try {
    const db = await createClient();
    await addProfileCharacterImage(db, user.id, id.data, new Uint8Array(await file.arrayBuffer()));
    revalidatePath('/settings/characters');
    return { status: 'ok', message: 'Image added.', characterId: id.data };
  } catch (error) {
    return failure(error);
  }
}

export async function removeLibraryImageAction(formData: FormData): Promise<LibraryActionResult> {
  const user = await requireUser();
  const parsed = parseForm(formData, idSchema);
  if (parsed === null) return BAD_REQUEST;
  try {
    const db = await createClient();
    await removeProfileCharacterImage(db, user.id, parsed.id);
    revalidatePath('/settings/characters');
    return { status: 'ok', message: 'Image removed.' };
  } catch (error) {
    return failure(error);
  }
}
