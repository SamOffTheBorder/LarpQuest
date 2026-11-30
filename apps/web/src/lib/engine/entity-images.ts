import 'server-only';

import { checkReferenceUpload, isCharacterType, isUuid } from '@/lib/engine/character-refs';
import { assertMember, holdsRole } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';

/**
 * Reference images attached to an entity (entity-image-references
 * capability). Display-only — nothing here calls a model or writes
 * `usage_log`.
 *
 * Upload/read permission matches the story's existing entity-field-edit
 * permission: story membership, not claim/control (see design.md D4's
 * correction — `updateEntityField` enforces no stricter check today). Delete
 * is the one place this capability is stricter than that precedent: the
 * uploader, or a member holding role owner/gm.
 */

const BUCKET = 'entity-reference-images';
const SIGNED_URL_TTL_SECONDS = 300;

export interface EntityReferenceImage {
  id: string;
  entityId: string;
  storyId: string;
  storagePath: string;
  uploadedBy: string | null;
  createdAt: string;
  url: string | null;
}

interface EntityReferenceImageRow {
  id: string;
  entity_id: string;
  story_id: string;
  storage_path: string;
  uploaded_by: string | null;
  created_at: string;
}

function toEntityReferenceImage(row: EntityReferenceImageRow, url: string | null = null): EntityReferenceImage {
  return {
    id: row.id,
    entityId: row.entity_id,
    storyId: row.story_id,
    storagePath: row.storage_path,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
    url,
  };
}

const COLUMNS = 'id, entity_id, story_id, storage_path, uploaded_by, created_at';

export class ReferenceImageNotFoundError extends Error {
  constructor(readonly imageId: string) {
    super(`Reference image ${imageId} not found.`);
    this.name = 'ReferenceImageNotFoundError';
  }
}

export class ReferenceImageDeleteForbiddenError extends Error {
  constructor(readonly imageId: string, readonly userId: string) {
    super(`User ${userId} may not delete reference image ${imageId}.`);
    this.name = 'ReferenceImageDeleteForbiddenError';
  }
}

/** Any story member may attach a reference image to any entity in that story. */
export async function uploadEntityImage(
  entityId: string,
  storyId: string,
  userId: string,
  file: { bytes: Uint8Array },
): Promise<EntityReferenceImage> {
  await assertMember(storyId, userId);
  if (!isUuid(storyId) || !isUuid(entityId)) throw new Error('Reference images attach to a character in this story.');

  const supabase = createServiceRoleClient();
  const character = await supabase.from('entities').select('id, type').eq('id', entityId).eq('story_id', storyId).maybeSingle();
  if (character.error !== null || character.data === null || !isCharacterType(character.data.type)) throw new Error('Reference images attach to a character in this story.');
  // The type and extension come from the bytes, never from the browser's claim.
  const checked = checkReferenceUpload(file.bytes);
  if ('error' in checked) throw new Error(checked.error);
  const storagePath = `${storyId}/${entityId}/${crypto.randomUUID()}.${checked.extension}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file.bytes, { contentType: checked.contentType });

  if (uploadError !== null) {
    throw new Error(`Failed to upload reference image: ${uploadError.message}`);
  }

  const { data, error } = await supabase
    .from('entity_reference_images')
    .insert({ entity_id: entityId, story_id: storyId, storage_path: storagePath, uploaded_by: userId })
    .select(COLUMNS)
    .single();

  if (error !== null) {
    throw new Error(`Failed to record reference image: ${error.message}`);
  }

  return toEntityReferenceImage(data);
}

/** Any story member may view the reference images attached to any entity in that story. */
export async function listEntityImages(entityId: string, storyId: string, userId: string): Promise<EntityReferenceImage[]> {
  await assertMember(storyId, userId);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('entity_reference_images')
    .select(COLUMNS)
    .eq('entity_id', entityId)
    .eq('story_id', storyId)
    .order('created_at');

  if (error !== null) {
    throw new Error(`Failed to list reference images: ${error.message}`);
  }

  if (data.length === 0) {
    return [];
  }

  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrls(
      data.map((row) => row.storage_path),
      SIGNED_URL_TTL_SECONDS,
    );

  return data.map((row, index) => toEntityReferenceImage(row, signed?.[index]?.signedUrl ?? null));
}

/** The uploader, or a member holding role owner/gm, may delete a reference image. */
export async function deleteEntityImage(imageId: string, userId: string): Promise<void> {
  const supabase = createServiceRoleClient();

  const { data: row, error: readError } = await supabase
    .from('entity_reference_images')
    .select(COLUMNS)
    .eq('id', imageId)
    .maybeSingle();

  if (readError !== null) {
    throw new Error(`Failed to read reference image: ${readError.message}`);
  }

  if (row === null) {
    throw new ReferenceImageNotFoundError(imageId);
  }

  await assertMember(row.story_id, userId);

  const isUploader = row.uploaded_by === userId;
  const isOwnerOrGm = await holdsRole(row.story_id, userId, ['owner', 'gm']);

  if (!isUploader && !isOwnerOrGm) {
    throw new ReferenceImageDeleteForbiddenError(imageId, userId);
  }

  const { error: storageError } = await supabase.storage.from(BUCKET).remove([row.storage_path]);

  if (storageError !== null) {
    throw new Error(`Failed to delete reference image file: ${storageError.message}`);
  }

  const { error: deleteError } = await supabase.from('entity_reference_images').delete().eq('id', imageId);

  if (deleteError !== null) {
    throw new Error(`Failed to delete reference image row: ${deleteError.message}`);
  }
}
