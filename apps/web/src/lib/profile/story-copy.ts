import 'server-only';

import { BASE_FIELD_KEYS, isCharacterLike } from '@/lib/engine/base-fields';
import {
  isCharacterType,
  isUuid,
  MAX_REFERENCE_IMAGE_BYTES,
  sniffReferenceImageType,
} from '@/lib/engine/character-refs';
import { createEntity } from '@/lib/engine/entities';
import { assertMember, holdsRole, InsufficientRoleError } from '@/lib/engine/membership';
import type { EntitySchema } from '@/lib/engine/schema';
import { getUniverseVersion } from '@/lib/engine/universes';

import {
  MAX_PROFILE_CHARACTERS,
  MAX_PROFILE_IMAGES,
  PROFILE_BUCKET,
  ProfileLibraryError,
  ProfileLibraryLimitError,
  countProfileCharacters,
  getProfileCharacter,
  libraryImageCheck,
  parseBaseFields,
  type LibraryDb,
  type ProfileCharacter,
} from './characters';

/**
 * Copying characters between the profile library and a story
 * (profile-character-library design D7 and D8). Shared by the server actions
 * and the CLI. Only base keys, the name and reference images ever cross;
 * `entity_private_fields`, universe-specific keys and controller-visible
 * fields are never read.
 */

const STORY_BUCKET = 'entity-reference-images';
const FREE_FORM_TYPE = 'character';

export interface SkippedKey {
  key: string;
  reason: string;
}

export interface ImportResult {
  entityId: string;
  entityType: string;
  copiedKeys: string[];
  skippedKeys: SkippedKey[];
  imagesCopied: number;
  imagesFailed: string[];
}

export interface SaveResult {
  characterId: string | null;
  name: string;
  copiedKeys: string[];
  skippedKeys: SkippedKey[];
  imagesCopied: number;
  imagesSkipped: string[];
  /** True when `skipIfExists` found this owner's character of the same name; nothing was written. */
  alreadyInLibrary: boolean;
}

/** Read the story's pinned, merged schema; null when the story has no universe. */
export async function loadStoryEntitySchema(db: LibraryDb, storyId: string): Promise<EntitySchema | null> {
  const { data, error } = await db
    .from('stories')
    .select('universe_id, universe_version')
    .eq('id', storyId)
    .maybeSingle();
  if (error) throw new ProfileLibraryError(`Could not read the story: ${error.message}`);
  if (data === null) throw new ProfileLibraryError('Story not found.');
  const row = data as unknown as { universe_id: string | null; universe_version: number | null };
  if (row.universe_id === null || row.universe_version === null) return null;
  return (await getUniverseVersion(row.universe_id, row.universe_version)).entitySchema;
}

/** Text-typed base keys the target type holds; a null schema means free-form. */
function textBaseKeys(schema: EntitySchema | null, typeKey: string): Set<string> {
  if (schema === null) return new Set(BASE_FIELD_KEYS);
  const out = new Set<string>();
  for (const field of schema.entity_types[typeKey]?.fields ?? []) {
    if (BASE_FIELD_KEYS.includes(field.key) && field.type === 'text') out.add(field.key);
  }
  return out;
}

function nonTextBaseKeys(schema: EntitySchema | null, typeKey: string): Set<string> {
  const out = new Set<string>();
  if (schema === null) return out;
  for (const field of schema.entity_types[typeKey]?.fields ?? []) {
    if (BASE_FIELD_KEYS.includes(field.key) && field.type !== 'text') out.add(field.key);
  }
  return out;
}

function pickTargetType(schema: EntitySchema | null, requested?: string): string {
  if (schema === null) {
    if (requested !== undefined && requested !== FREE_FORM_TYPE) {
      throw new ProfileLibraryError('This story has no universe, so a character is free-form.');
    }
    return FREE_FORM_TYPE;
  }
  if (requested !== undefined) {
    if (!isCharacterLike(schema, requested)) throw new ProfileLibraryError('That type does not hold characters.');
    return requested;
  }
  const keys = Object.keys(schema.entity_types);
  const preferred =
    keys.includes(FREE_FORM_TYPE) && isCharacterLike(schema, FREE_FORM_TYPE)
      ? FREE_FORM_TYPE
      : keys.find((key) => isCharacterLike(schema, key));
  if (preferred === undefined) throw new ProfileLibraryError('This story has no character type.');
  return preferred;
}

export interface ImportDeps {
  /** Reads the library (user-scoped in actions, service role in the CLI). */
  db: LibraryDb;
  /** Service role: reads the owner's library images, writes story images, reads the story. */
  service: LibraryDb;
}

export async function importLibraryCharacter(
  deps: ImportDeps,
  storyId: string,
  userId: string,
  libraryCharacterId: string,
  targetType?: string,
): Promise<ImportResult> {
  if (!isUuid(storyId) || !isUuid(libraryCharacterId)) throw new ProfileLibraryError('Invalid id.');
  if (!(await holdsRole(storyId, userId, ['owner', 'gm', 'player']))) {
    throw new ProfileLibraryError('Only the owner, a GM or a player can add a character.');
  }
  const character = await getProfileCharacter(deps.db, userId, libraryCharacterId);
  if (character === null) throw new ProfileLibraryError('Library character not found.');

  const schema = await loadStoryEntitySchema(deps.service, storyId);
  const typeKey = pickTargetType(schema, targetType);
  const accepted = textBaseKeys(schema, typeKey);
  const clash = nonTextBaseKeys(schema, typeKey);

  const data: Record<string, string> = {};
  const skippedKeys: SkippedKey[] = [];
  for (const [key, value] of Object.entries(character.data)) {
    if (accepted.has(key)) data[key] = value;
    else if (clash.has(key)) skippedKeys.push({ key, reason: 'the story type holds this key with a different type' });
    else skippedKeys.push({ key, reason: 'the story type has no such field' });
  }

  // An owner or GM adds an unclaimed character; a player creates it already controlled by them, in the
  // same RPC (which writes the history row), because claiming afterwards needs owner or GM.
  const isOwnerOrGm = await holdsRole(storyId, userId, ['owner', 'gm']);
  const entity = await createEntity(storyId, userId, {
    type: typeKey,
    name: character.name,
    data,
    controlledBy: isOwnerOrGm ? null : userId,
  });

  const copy = await copyLibraryImagesToStory(deps.service, userId, character, storyId, entity.id);
  return {
    entityId: entity.id,
    entityType: typeKey,
    copiedKeys: Object.keys(data),
    skippedKeys,
    imagesCopied: copy.copied,
    imagesFailed: copy.failed,
  };
}

/** Image copy, library to story. Path-checked before any service-role read. */
export async function copyLibraryImagesToStory(
  service: LibraryDb,
  userId: string,
  character: ProfileCharacter,
  storyId: string,
  entityId: string,
): Promise<{ copied: number; failed: string[] }> {
  const prefix = `${userId}/${character.id}/`;
  const failed: string[] = [];
  let copied = 0;
  for (const image of character.images) {
    if (!image.storagePath.startsWith(prefix) || image.storagePath.includes('..')) {
      failed.push(`${image.id}: path outside the character folder`);
      continue;
    }
    try {
      const download = await service.storage.from(PROFILE_BUCKET).download(image.storagePath);
      if (download.error !== null || download.data === null) throw new Error('could not read the image');
      const bytes = new Uint8Array(await download.data.arrayBuffer());
      if (bytes.length > MAX_REFERENCE_IMAGE_BYTES) throw new Error('larger than the 2 MB story limit');
      const type = sniffReferenceImageType(bytes);
      if (type === null) throw new Error('not a PNG, JPEG or WebP image');
      const ext = type === 'image/jpeg' ? 'jpg' : type.slice('image/'.length);
      const path = `${storyId}/${entityId}/${crypto.randomUUID()}.${ext}`;
      const up = await service.storage.from(STORY_BUCKET).upload(path, bytes, { contentType: type });
      if (up.error !== null) throw new Error(up.error.message);
      const row = await service
        .from('entity_reference_images')
        .insert({ entity_id: entityId, story_id: storyId, storage_path: path, uploaded_by: userId });
      if (row.error) {
        await service.storage.from(STORY_BUCKET).remove([path]);
        throw new Error(row.error.message);
      }
      copied += 1;
    } catch (error) {
      failed.push(`${image.id}: ${error instanceof Error ? error.message : 'copy failed'}`);
    }
  }
  return { copied, failed };
}

export interface SaveDeps {
  /**
   * Reads the story entity and its images. Service role in the action (after the membership check):
   * the entity tables' read policies call is_story_member, which logged-in users cannot execute.
   */
  db: LibraryDb;
  /** Writes the library row and objects (user-scoped in actions, service role in the CLI). */
  libraryDb: LibraryDb;
  /** Service role: reads the story schema and story image bytes. */
  service: LibraryDb;
}

/**
 * Who may save a story character to their own library: every member of the story, whatever their
 * rank (owner decision 2026-11-26, relaxing the earlier owner/GM/claiming-player rule). The copy
 * carries only the base keys, the name and images the saver can already read, so nothing
 * GM-private moves. The entity page uses this for the button; `saveEntityToLibrary` enforces it.
 */
export async function canSaveEntityToLibrary(storyId: string, userId: string): Promise<boolean> {
  return holdsRole(storyId, userId, ['owner', 'gm', 'player', 'spectator']);
}

export async function saveEntityToLibrary(
  deps: SaveDeps,
  storyId: string,
  entityId: string,
  userId: string,
  options: { dryRun?: boolean; skipIfExists?: boolean } = {},
): Promise<SaveResult> {
  if (!isUuid(storyId) || !isUuid(entityId)) throw new ProfileLibraryError('Invalid id.');
  await assertMember(storyId, userId);

  const { data: row, error } = await deps.db
    .from('entities')
    .select('id, story_id, type, name, data, controlled_by')
    .eq('id', entityId)
    .eq('story_id', storyId)
    .maybeSingle();
  if (error) throw new ProfileLibraryError(`Could not read the character: ${error.message}`);
  if (row === null) throw new ProfileLibraryError('Character not found.');
  const entity = row as unknown as { type: string; name: string; data: unknown; controlled_by: string | null };
  if (!(await canSaveEntityToLibrary(storyId, userId))) {
    throw new InsufficientRoleError(storyId, userId, ['owner', 'gm', 'player', 'spectator']);
  }

  const schema = await loadStoryEntitySchema(deps.service, storyId);
  // With no universe the base schema applies: the free-form character type is the only character.
  const characterLike = schema === null ? isCharacterType(entity.type) : isCharacterLike(schema, entity.type);
  if (!characterLike) throw new ProfileLibraryError('Only characters can be saved to the library.');
  const accepted = textBaseKeys(schema, entity.type);
  const clash = nonTextBaseKeys(schema, entity.type);
  const raw = (entity.data !== null && typeof entity.data === 'object' ? entity.data : {}) as Record<string, unknown>;

  const data: Record<string, string> = {};
  const skippedKeys: SkippedKey[] = [];
  for (const key of BASE_FIELD_KEYS) {
    if (raw[key] === undefined) continue;
    if (clash.has(key) || (accepted.has(key) && typeof raw[key] !== 'string')) {
      skippedKeys.push({ key, reason: 'not a text field' });
    } else if (accepted.has(key)) {
      data[key] = raw[key] as string;
    }
  }
  const clean = parseBaseFields(data);

  const libraryName = entity.name.trim().slice(0, 120);
  if (options.skipIfExists) {
    const { data: existing, error: existingError } = await deps.libraryDb
      .from('profile_characters')
      .select('id')
      .eq('user_id', userId)
      .eq('name', libraryName);
    if (existingError) throw new ProfileLibraryError(`Could not check the library: ${existingError.message}`);
    const found = (existing ?? []) as unknown as { id: string }[];
    if (found.length > 0) {
      return {
        characterId: found[0]!.id,
        name: entity.name,
        copiedKeys: [],
        skippedKeys: [],
        imagesCopied: 0,
        imagesSkipped: [],
        alreadyInLibrary: true,
      };
    }
  }

  if (!options.dryRun && (await countProfileCharacters(deps.libraryDb, userId)) >= MAX_PROFILE_CHARACTERS) {
    throw new ProfileLibraryLimitError(`Your library is full (${MAX_PROFILE_CHARACTERS} characters).`);
  }

  const { data: imageRows, error: imageError } = await deps.db
    .from('entity_reference_images')
    .select('id, storage_path, created_at')
    .eq('entity_id', entityId)
    .eq('story_id', storyId)
    .order('created_at');
  if (imageError) throw new ProfileLibraryError(`Could not read the images: ${imageError.message}`);
  const images = (imageRows ?? []) as unknown as { id: string; storage_path: string }[];

  const imagesSkipped: string[] = [];
  const toCopy = images.slice(0, MAX_PROFILE_IMAGES);
  for (const extra of images.slice(MAX_PROFILE_IMAGES)) {
    imagesSkipped.push(`${extra.id}: over the ${MAX_PROFILE_IMAGES}-image limit`);
  }

  if (options.dryRun) {
    return {
      characterId: null,
      name: entity.name,
      copiedKeys: Object.keys(clean),
      skippedKeys,
      imagesCopied: toCopy.length,
      imagesSkipped,
      alreadyInLibrary: false,
    };
  }

  const created = await deps.libraryDb
    .from('profile_characters')
    .insert({ user_id: userId, name: libraryName, data: clean })
    .select('id')
    .single();
  if (created.error || created.data === null) {
    throw new ProfileLibraryError(`Could not save to the library: ${created.error?.message ?? 'no row returned'}`);
  }
  const characterId = (created.data as unknown as { id: string }).id;

  let imagesCopied = 0;
  for (const image of toCopy) {
    // Only objects inside this entity's story folder are read.
    if (!image.storage_path.startsWith(`${storyId}/${entityId}/`)) {
      imagesSkipped.push(`${image.id}: path outside the character folder`);
      continue;
    }
    try {
      const download = await deps.service.storage.from(STORY_BUCKET).download(image.storage_path);
      if (download.error !== null || download.data === null) throw new Error('could not read the image');
      const bytes = new Uint8Array(await download.data.arrayBuffer());
      const checked = libraryImageCheck(bytes);
      if ('error' in checked) throw new Error(checked.error);
      const path = `${userId}/${characterId}/${crypto.randomUUID()}.${checked.extension}`;
      const up = await deps.libraryDb.storage
        .from(PROFILE_BUCKET)
        .upload(path, bytes, { contentType: checked.contentType, upsert: false });
      if (up.error !== null) throw new Error(up.error.message);
      const inserted = await deps.libraryDb
        .from('profile_character_images')
        .insert({ character_id: characterId, user_id: userId, storage_path: path });
      if (inserted.error) {
        await deps.libraryDb.storage.from(PROFILE_BUCKET).remove([path]);
        throw new Error(inserted.error.message);
      }
      imagesCopied += 1;
    } catch (err) {
      imagesSkipped.push(`${image.id}: ${err instanceof Error ? err.message : 'copy failed'}`);
    }
  }

  return {
    characterId,
    name: entity.name,
    copiedKeys: Object.keys(clean),
    skippedKeys,
    imagesCopied,
    imagesSkipped,
    alreadyInLibrary: false,
  };
}
