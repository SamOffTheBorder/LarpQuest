import type { SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

import { BASE_FIELD_KEYS } from '@/lib/engine/base-fields';
import { MAX_REFERENCE_IMAGE_BYTES, sniffReferenceImageType } from '@/lib/engine/character-refs';
import type { Database } from '@/lib/supabase/database.types';

/**
 * The owner's profile character library (profile-character-library, slice 2).
 *
 * Every function takes the Supabase client as a parameter: server actions pass
 * the user-scoped client (RLS applies), the CLI passes the service-role client
 * and relies on the explicit `user_id` filters below. Library `data` holds the
 * base character keys only, never universe-specific fields.
 */

export type LibraryDb = SupabaseClient<Database>;

export const PROFILE_BUCKET = 'profile-character-images';
export const MAX_PROFILE_CHARACTERS = 50;
export const MAX_PROFILE_IMAGES = 8;
// Same 2 MB cap as story reference images, so a saved character's images always copy into a story and the
// file stays under the 3 MB server-action body limit (next.config.ts). The bucket's own 5 MB cap is looser.
export const MAX_PROFILE_IMAGE_BYTES = MAX_REFERENCE_IMAGE_BYTES;
export const MAX_BASE_FIELD_LENGTH = 20000;
export const MAX_NAME_LENGTH = 120;

export interface ProfileCharacterImage {
  id: string;
  characterId: string;
  storagePath: string;
}

export interface ProfileCharacter {
  id: string;
  userId: string;
  name: string;
  data: Record<string, string>;
  updatedAt: string;
  images: ProfileCharacterImage[];
}

export class ProfileLibraryLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProfileLibraryLimitError';
  }
}

export class ProfileLibraryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProfileLibraryError';
  }
}

/** Strict: only the base keys, each a string. Blank values are dropped. */
export const baseFieldsSchema = z
  .object(
    Object.fromEntries(
      BASE_FIELD_KEYS.map((key) => [key, z.string().max(MAX_BASE_FIELD_LENGTH).optional()]),
    ) as Record<string, z.ZodOptional<z.ZodString>>,
  )
  .strict();

export const nameSchema = z.string().trim().min(1, 'Name is required.').max(MAX_NAME_LENGTH);

export function parseBaseFields(raw: unknown): Record<string, string> {
  const parsed = baseFieldsSchema.parse(raw ?? {});
  const out: Record<string, string> = {};
  for (const key of BASE_FIELD_KEYS) {
    const value = parsed[key]?.trim();
    if (value !== undefined && value !== '') out[key] = value;
  }
  return out;
}

interface CharacterRow {
  id: string;
  user_id: string;
  name: string;
  data: unknown;
  updated_at: string;
}
interface ImageRow {
  id: string;
  character_id: string;
  storage_path: string;
}

function toData(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const key of BASE_FIELD_KEYS) {
      const value = (raw as Record<string, unknown>)[key];
      if (typeof value === 'string' && value !== '') out[key] = value;
    }
  }
  return out;
}

function toCharacter(row: CharacterRow, images: ImageRow[]): ProfileCharacter {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    data: toData(row.data),
    updatedAt: row.updated_at,
    images: images
      .filter((image) => image.character_id === row.id)
      .map((image) => ({ id: image.id, characterId: image.character_id, storagePath: image.storage_path })),
  };
}

const CHARACTER_COLUMNS = 'id, user_id, name, data, updated_at';
const IMAGE_COLUMNS = 'id, character_id, storage_path';

export async function listProfileCharacters(db: LibraryDb, userId: string): Promise<ProfileCharacter[]> {
  const { data: rows, error } = await db
    .from('profile_characters')
    .select(CHARACTER_COLUMNS)
    .eq('user_id', userId)
    .order('name');
  if (error) throw new ProfileLibraryError(`Could not load the library: ${error.message}`);
  const characters = (rows ?? []) as unknown as CharacterRow[];
  if (characters.length === 0) return [];
  const { data: imageRows, error: imageError } = await db
    .from('profile_character_images')
    .select(IMAGE_COLUMNS)
    .eq('user_id', userId)
    .order('created_at');
  if (imageError) throw new ProfileLibraryError(`Could not load library images: ${imageError.message}`);
  const images = (imageRows ?? []) as unknown as ImageRow[];
  return characters.map((row) => toCharacter(row, images));
}

export async function getProfileCharacter(
  db: LibraryDb,
  userId: string,
  characterId: string,
): Promise<ProfileCharacter | null> {
  const { data: row, error } = await db
    .from('profile_characters')
    .select(CHARACTER_COLUMNS)
    .eq('id', characterId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new ProfileLibraryError(`Could not load the character: ${error.message}`);
  if (row === null) return null;
  const { data: imageRows, error: imageError } = await db
    .from('profile_character_images')
    .select(IMAGE_COLUMNS)
    .eq('character_id', characterId)
    .eq('user_id', userId)
    .order('created_at');
  if (imageError) throw new ProfileLibraryError(`Could not load library images: ${imageError.message}`);
  return toCharacter(row as unknown as CharacterRow, (imageRows ?? []) as unknown as ImageRow[]);
}

export async function countProfileCharacters(db: LibraryDb, userId: string): Promise<number> {
  const { count, error } = await db
    .from('profile_characters')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) throw new ProfileLibraryError(`Could not count library characters: ${error.message}`);
  return count ?? 0;
}

export async function createProfileCharacter(
  db: LibraryDb,
  userId: string,
  input: { name: string; data: unknown },
): Promise<ProfileCharacter> {
  const name = nameSchema.parse(input.name);
  const data = parseBaseFields(input.data);
  if ((await countProfileCharacters(db, userId)) >= MAX_PROFILE_CHARACTERS) {
    throw new ProfileLibraryLimitError(`Your library is full (${MAX_PROFILE_CHARACTERS} characters).`);
  }
  const { data: row, error } = await db
    .from('profile_characters')
    .insert({ user_id: userId, name, data })
    .select(CHARACTER_COLUMNS)
    .single();
  if (error || row === null) {
    throw new ProfileLibraryError(`Could not create the character: ${error?.message ?? 'no row returned'}`);
  }
  return toCharacter(row as unknown as CharacterRow, []);
}

export async function updateProfileCharacter(
  db: LibraryDb,
  userId: string,
  characterId: string,
  input: { name: string; data: unknown },
): Promise<void> {
  const name = nameSchema.parse(input.name);
  const data = parseBaseFields(input.data);
  const { data: rows, error } = await db
    .from('profile_characters')
    .update({ name, data })
    .eq('id', characterId)
    .eq('user_id', userId)
    .select('id');
  if (error) throw new ProfileLibraryError(`Could not save the character: ${error.message}`);
  if (((rows ?? []) as unknown[]).length === 0) throw new ProfileLibraryError('Character not found.');
}

/** Remove every storage object under `<userId>/<characterId>/` (or `<userId>/`). */
export async function removeLibraryFolder(db: LibraryDb, folder: string): Promise<void> {
  const bucket = db.storage.from(PROFILE_BUCKET);
  const { data: entries, error } = await bucket.list(folder);
  if (error) throw new ProfileLibraryError(`Could not list library images: ${error.message}`);
  const files: string[] = [];
  const subfolders: string[] = [];
  for (const entry of entries ?? []) {
    const path = `${folder}/${entry.name}`;
    // Storage lists a folder as an entry without an id.
    if (entry.id === null || entry.id === undefined) subfolders.push(path);
    else files.push(path);
  }
  if (files.length > 0) {
    const { error: removeError } = await bucket.remove(files);
    if (removeError) throw new ProfileLibraryError(`Could not remove library images: ${removeError.message}`);
  }
  for (const sub of subfolders) await removeLibraryFolder(db, sub);
}

/** Delete the storage objects first, then the row (images cascade). */
export async function deleteProfileCharacter(db: LibraryDb, userId: string, characterId: string): Promise<void> {
  const existing = await getProfileCharacter(db, userId, characterId);
  if (existing === null) throw new ProfileLibraryError('Character not found.');
  await removeLibraryFolder(db, `${userId}/${characterId}`);
  const { error } = await db.from('profile_characters').delete().eq('id', characterId).eq('user_id', userId);
  if (error) throw new ProfileLibraryError(`Could not delete the character: ${error.message}`);
}

export function libraryImageCheck(
  bytes: Uint8Array,
): { contentType: string; extension: string } | { error: string } {
  if (bytes.length === 0) return { error: 'The file is empty.' };
  if (bytes.length > MAX_PROFILE_IMAGE_BYTES) return { error: 'The image is larger than 2 MB.' };
  const contentType = sniffReferenceImageType(bytes);
  if (contentType === null) return { error: 'Only PNG, JPEG or WebP images are accepted.' };
  return { contentType, extension: contentType === 'image/jpeg' ? 'jpg' : contentType.slice('image/'.length) };
}

export async function addProfileCharacterImage(
  db: LibraryDb,
  userId: string,
  characterId: string,
  bytes: Uint8Array,
): Promise<ProfileCharacterImage> {
  const existing = await getProfileCharacter(db, userId, characterId);
  if (existing === null) throw new ProfileLibraryError('Character not found.');
  if (existing.images.length >= MAX_PROFILE_IMAGES) {
    throw new ProfileLibraryLimitError(`A character holds at most ${MAX_PROFILE_IMAGES} images.`);
  }
  const checked = libraryImageCheck(bytes);
  if ('error' in checked) throw new ProfileLibraryError(checked.error);
  const path = `${userId}/${characterId}/${crypto.randomUUID()}.${checked.extension}`;
  const { error: uploadError } = await db.storage
    .from(PROFILE_BUCKET)
    .upload(path, bytes, { contentType: checked.contentType, upsert: false });
  if (uploadError) throw new ProfileLibraryError(`Could not upload the image: ${uploadError.message}`);
  const { data: row, error } = await db
    .from('profile_character_images')
    .insert({ character_id: characterId, user_id: userId, storage_path: path })
    .select(IMAGE_COLUMNS)
    .single();
  if (error || row === null) {
    await db.storage.from(PROFILE_BUCKET).remove([path]);
    throw new ProfileLibraryError(`Could not record the image: ${error?.message ?? 'no row returned'}`);
  }
  const image = row as unknown as ImageRow;
  return { id: image.id, characterId: image.character_id, storagePath: image.storage_path };
}

export async function removeProfileCharacterImage(
  db: LibraryDb,
  userId: string,
  imageId: string,
): Promise<void> {
  const { data: row, error } = await db
    .from('profile_character_images')
    .select(IMAGE_COLUMNS)
    .eq('id', imageId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new ProfileLibraryError(`Could not load the image: ${error.message}`);
  if (row === null) throw new ProfileLibraryError('Image not found.');
  const image = row as unknown as ImageRow;
  const { error: removeError } = await db.storage.from(PROFILE_BUCKET).remove([image.storage_path]);
  if (removeError) throw new ProfileLibraryError(`Could not remove the image: ${removeError.message}`);
  const { error: deleteError } = await db
    .from('profile_character_images')
    .delete()
    .eq('id', imageId)
    .eq('user_id', userId);
  if (deleteError) throw new ProfileLibraryError(`Could not remove the image: ${deleteError.message}`);
}
