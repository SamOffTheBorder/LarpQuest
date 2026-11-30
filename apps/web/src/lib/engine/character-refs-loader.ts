import 'server-only';

import {
  capReferences, compareCreatedAt, isCharacterType, MAX_REFERENCE_IMAGE_BYTES, orderReferenceRows, pickDepictedCharacters, REFERENCE_CONTENT_TYPES, safeReferenceName, sniffReferenceImageType,
  type ReferenceImage,
} from '@/lib/engine/character-refs';
import { createServiceRoleClient } from '@/lib/supabase/server';

const BUCKET = 'entity-reference-images';

/**
 * The download uses the service role, so only `<story>/<entity>/<file>` is
 * trusted: the file part is a plain name, so no `.`/`..`, empty, backslash,
 * `%` or control-character segments can escape the folder.
 */
function isTrustedPath(path: string, storyId: string, entityId: string): boolean {
  const prefix = `${storyId}/${entityId}/`;
  if (!path.startsWith(prefix)) return false;
  const file = path.slice(prefix.length);
  return /^[A-Za-z0-9._-]+$/.test(file) && file !== '.' && file !== '..';
}

/**
 * Reference images for the characters a render prompt depicts. Never throws:
 * any failure means no references, and the render proceeds exactly as before.
 * Candidates are character entities the chapter touched, in this story only.
 */
export async function loadCharacterReferences(storyId: string, chapterId: string, prompt: string): Promise<ReferenceImage[]> {
  try {
    const supabase = createServiceRoleClient();
    const chapter = await supabase.from('chapters').select('entity_ids').eq('id', chapterId).eq('story_id', storyId).single();
    const touched: string[] = chapter.error === null ? (chapter.data?.entity_ids ?? []) : [];
    if (touched.length === 0) return [];

    const entityResult = await supabase.from('entities').select('id, story_id, name, aliases, created_at, type')
      .eq('story_id', storyId).in('id', touched).order('created_at').order('id');
    if (entityResult.error !== null || !Array.isArray(entityResult.data)) return [];
    // Sorted in code as well, so same-name ties resolve the same way whatever order rows arrive in.
    // The type is checked in code (isCharacterType) so 'Character' and 'character' agree everywhere.
    const ordered = entityResult.data.filter((row) => isCharacterType(row.type)).sort(compareCreatedAt);
    const depicted = pickDepictedCharacters(prompt, ordered, storyId);
    if (depicted.length === 0) return [];

    const imageResult = await supabase.from('entity_reference_images').select('id, entity_id, storage_path, is_primary, created_at')
      .eq('story_id', storyId).in('entity_id', depicted.map((entity) => entity.id)).order('created_at');
    if (imageResult.error !== null || !Array.isArray(imageResult.data)) return [];
    const byEntity = new Map<string, { id: string; storage_path: string; is_primary: boolean; created_at: string }[]>();
    for (const row of imageResult.data) {
      // The download uses the service role, so only paths under this story and character are trusted.
      if (typeof row.storage_path !== 'string' || !isTrustedPath(row.storage_path, storyId, row.entity_id)) continue;
      byEntity.set(row.entity_id, [...(byEntity.get(row.entity_id) ?? []), row]);
    }

    // The primary image first, else the oldest.
    for (const [entityId, rows] of byEntity) byEntity.set(entityId, orderReferenceRows(rows));
    const references: ReferenceImage[] = [];
    // The cap is applied before downloading: a failed, oversized or mismatched
    // download leaves that character without a reference; there is no fallback.
    for (const { entity, images } of capReferences(depicted, byEntity)) {
      const file = await supabase.storage.from(BUCKET).download(images[0]!.storage_path);
      if (file.error !== null || file.data === null) continue;
      const contentType = file.data.type;
      if (!REFERENCE_CONTENT_TYPES.includes(contentType) || file.data.size > MAX_REFERENCE_IMAGE_BYTES) continue;
      const bytes = new Uint8Array(await file.data.arrayBuffer());
      if (sniffReferenceImageType(bytes) !== contentType) continue;
      references.push({ name: safeReferenceName(entity.name), bytes, contentType });
    }
    return references;
  } catch (cause) {
    console.warn('character references unavailable', { storyId, chapterId, message: cause instanceof Error ? cause.message : String(cause) });
    return [];
  }
}
