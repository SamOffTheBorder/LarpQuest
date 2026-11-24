import 'server-only';
import { buildMemberArchiveDocuments } from './public-archive';

import { isOwner } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';
import type { CampaignImageAsset } from './campaign-folder';

const ASSET_BUCKET = 'story-import-assets';

export interface CampaignSupplementalContents {
  /** All original Markdown documents, keyed by a campaign-root-relative path. */
  sourceDocuments: Readonly<Record<string, string>>;
  /** Image files preserved from the campaign directory. */
  imageAssets: readonly CampaignImageAsset[];
  /** Character full name -> entity id, for linking a portrait when its name matches. */
  entityIds?: Readonly<Record<string, string>>;
}

export interface CampaignSupplementalResult {
  sourceDocumentsSynced: number;
  imageAssetsSynced: number;
}

function assertPortableSourcePath(sourcePath: string): string {
  const normalized = sourcePath.replaceAll('\\', '/').replace(/^\.\//, '');
  if (normalized === '' || normalized.startsWith('/') || normalized.includes('../')) {
    throw new Error(`Unsafe campaign source path: ${sourcePath}`);
  }
  return normalized;
}

function entityIdForPortrait(sourcePath: string, entityIds: Readonly<Record<string, string>>): string | null {
  const filename = sourcePath.split('/').at(-1) ?? '';
  const basename = filename.replace(/\.[^.]+$/, '').toLocaleLowerCase();
  const entry = Object.entries(entityIds).find(([name]) => name.toLocaleLowerCase().split(/\s+/)[0] === basename);
  return entry?.[1] ?? null;
}

/**
 * Idempotently preserves source material that StoryForge has not normalized
 * into a chapter/entity yet. This deliberately does not touch chapters or
 * entity history, so it is safe to run on an already-imported campaign.
 */
export async function syncCampaignSupplementalContent(
  ownerId: string,
  storyId: string,
  contents: CampaignSupplementalContents,
  options: { verbatimDocuments?: boolean } = {},
): Promise<CampaignSupplementalResult> {
  if (!(await isOwner(storyId, ownerId))) {
    throw new Error(`User is not the owner of story ${storyId}.`);
  }

  const supabase = createServiceRoleClient();
  // The configured path hands over documents that are already player-safe, so the legacy filter must not run on them.
  const archive = options.verbatimDocuments === true ? contents.sourceDocuments : buildMemberArchiveDocuments(contents.sourceDocuments);
  const documents = Object.entries(archive)
    .map(([sourcePath, content]) => ({ story_id: storyId, source_path: assertPortableSourcePath(sourcePath), content }))
    .sort((left, right) => left.source_path.localeCompare(right.source_path));

  if (documents.length > 0) {
    const { error } = await supabase
      .from('story_import_sources')
      .upsert(documents, { onConflict: 'story_id,source_path' });
    if (error !== null) {
      throw new Error(`Failed to preserve campaign source documents: ${error.message}`);
    }
  }

  let imageAssetsSynced = 0;
  for (const asset of [...contents.imageAssets].sort((left, right) => left.sourcePath.localeCompare(right.sourcePath))) {
    const sourcePath = assertPortableSourcePath(asset.sourcePath);
    const storagePath = `${storyId}/${sourcePath}`;
    const { error: uploadError } = await supabase.storage
      .from(ASSET_BUCKET)
      .upload(storagePath, asset.bytes, { contentType: asset.contentType, upsert: true });
    if (uploadError !== null) {
      throw new Error(`Failed to upload campaign asset ${sourcePath}: ${uploadError.message}`);
    }

    const { error: assetError } = await supabase
      .from('story_import_assets')
      .upsert({
        story_id: storyId,
        source_path: sourcePath,
        storage_path: storagePath,
        content_type: asset.contentType,
        byte_size: asset.bytes.byteLength,
        entity_id: entityIdForPortrait(sourcePath, contents.entityIds ?? {}),
      }, { onConflict: 'story_id,source_path' });
    if (assetError !== null) {
      throw new Error(`Failed to preserve campaign asset ${sourcePath}: ${assetError.message}`);
    }
    imageAssetsSynced += 1;
  }

  return { sourceDocumentsSynced: documents.length, imageAssetsSynced };
}
