import 'server-only';
import { isLiveChapter } from '@/lib/memory/live-chapters';

import { projectImageRenderPrompt } from '@/lib/engine/image-context';
import { generateImage } from '@/lib/ai/media-gateway';
import { needsNoOpenRouterKey, resolveModel } from '@/lib/ai/roles';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { requireRole } from '@/lib/engine/membership';
import { resolveUserApiKey } from '@/lib/ai/api-key';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';

/**
 * Manga-panel image generation (Phase 8 — chapter-illustration capability).
 *
 * Opt-in per story, disabled by default, stored at
 * `stories.turn_config.media.illustration` — same jsonb-merge pattern
 * `mode-switching.ts` uses for `active_mode`, preserving unrelated
 * `turn_config` keys.
 *
 * Generation is triggered once a chapter's `image_prompts` are written (see
 * `image-prompts.ts`) and never blocks publication, prompt generation, or
 * anything else — a failure here only ever touches its own `chapter_images`
 * row.
 */

const BUCKET = 'chapter-images';

export interface ChapterImageRecord {
  id: string;
  chapterId: string;
  storyId: string;
  prompt: string | null;
  storagePath: string | null;
  status: 'queued' | 'complete' | 'failed';
  error: string | null;
}

interface ChapterImageRow {
  id: string;
  chapter_id: string;
  story_id: string;
  prompt: string | null;
  storage_path: string | null;
  status: string;
  error: string | null;
}

function toChapterImageRecord(row: ChapterImageRow): ChapterImageRecord {
  return {
    id: row.id,
    chapterId: row.chapter_id,
    storyId: row.story_id,
    prompt: row.prompt,
    storagePath: row.storage_path,
    status: row.status as ChapterImageRecord['status'],
    error: row.error,
  };
}

const CHAPTER_IMAGE_COLUMNS = 'id, chapter_id, story_id, prompt, storage_path, status, error';

async function mergeTurnConfig(storyId: string, patch: (current: Record<string, unknown>) => Record<string, unknown>) {
  const supabase = createServiceRoleClient();

  const { data: story, error: readError } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();

  if (readError !== null) {
    throw new Error(`Failed to read story turn_config: ${readError.message}`);
  }

  const turnConfig = (story.turn_config ?? {}) as Record<string, unknown>;
  const nextConfig = patch(turnConfig);

  const { error: updateError } = await supabase
    .from('stories')
    .update({ turn_config: toJson(nextConfig) })
    .eq('id', storyId);

  if (updateError !== null) {
    throw new Error(`Failed to update story turn_config: ${updateError.message}`);
  }
}

function withMediaFlag(
  turnConfig: Record<string, unknown>,
  key: 'illustration' | 'video',
  enabled: boolean,
): Record<string, unknown> {
  const media = (turnConfig.media ?? {}) as Record<string, unknown>;
  return { ...turnConfig, media: { ...media, [key]: enabled } };
}

export function isIllustrationEnabled(turnConfig: Record<string, unknown> | null | undefined): boolean {
  const media = (turnConfig?.media ?? {}) as Record<string, unknown>;
  return media.illustration === true;
}

/** Owner/GM only. Disabling stops future generation; existing images are kept. */
export async function setIllustrationEnabled(storyId: string, userId: string, enabled: boolean): Promise<void> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  await mergeTurnConfig(storyId, (current) => withMediaFlag(current, 'illustration', enabled));
}

/**
 * Called once a chapter's `image_prompts` are written. Queues one
 * `chapter_images` row per prompt (only when the story has illustration
 * enabled) and dispatches generation for each. Never throws on an individual
 * generation failure — each image's own row records that.
 */
export async function queueChapterIllustration(chapterId: string, storyId: string, prompts: readonly string[]): Promise<void> {
  const { consumeProjectedPromptProvenance } = await import('@/lib/engine/image-prompts');
  if (!consumeProjectedPromptProvenance(chapterId, storyId, prompts)) {
    const reason = 'Image prompt provenance is unverified or already consumed; generate fresh prompts from public prose.';
    console.warn('chapter illustration refused', { chapterId, storyId, reason });
    throw new Error(reason);
  }

  const supabase = createServiceRoleClient();

  const { data: story, error: storyError } = await supabase
    .from('stories')
    .select('turn_config')
    .eq('id', storyId)
    .single();

  if (storyError !== null) {
    throw new Error(`Failed to read story turn_config: ${storyError.message}`);
  }

  if (!isIllustrationEnabled(story.turn_config as Record<string, unknown> | null)) {
    return;
  }

  for (const rawPrompt of prompts) {
    const prompt = projectImageRenderPrompt(rawPrompt);
    const { data, error } = await supabase
      .from('chapter_images')
      .insert({ chapter_id: chapterId, story_id: storyId, prompt, status: 'queued' })
      .select('id')
      .single();

    if (error !== null) {
      throw new Error(`Failed to queue chapter image: ${error.message}`);
    }

    await renderChapterImage(data.id, prompt);
  }
}

/** Owner/GM only. Regenerate from current public prose, never stored prompt strings. */
export async function regenerateChapterImages(chapterId: string, userId: string): Promise<void> {
  const supabase = createServiceRoleClient();
  const { data: chapter, error } = await supabase.from('chapters').select('story_id').eq('id', chapterId).single();
  if (error !== null) throw new Error(`Failed to read chapter: ${error.message}`);
  await requireRole(chapter.story_id, userId, ['owner', 'gm']);
  const { generatePrompts } = await import('@/lib/engine/image-prompts');
  const prompts = await generatePrompts(chapterId, chapter.story_id);
  if (prompts === null) return;
  const { error: writeError } = await supabase.from('chapters').update({ image_prompts: toJson([...prompts]) }).eq('id', chapterId);
  if (writeError !== null) throw new Error(`Failed to write fresh image prompts: ${writeError.message}`);
  await queueChapterIllustration(chapterId, chapter.story_id, prompts);
}

/**
 * Renders one `chapter_images` row's image and uploads it to Storage.
 * Failure marks the row `failed` with the error; it never touches the
 * chapter, the prompt queue, or any other `chapter_images` row.
 */
export async function generateChapterImage(chapterImageId: string): Promise<ChapterImageRecord> {
  return renderChapterImage(chapterImageId);
}

async function renderChapterImage(chapterImageId: string, freshPrompt?: string): Promise<ChapterImageRecord> {
  const supabase = createServiceRoleClient();

  const { data: row, error: readError } = await supabase
    .from('chapter_images')
    .select(CHAPTER_IMAGE_COLUMNS)
    .eq('id', chapterImageId)
    .single();

  if (readError !== null) {
    throw new Error(`Failed to read chapter_images row: ${readError.message}`);
  }

  const storyResult = await supabase.from('stories').select('model_config, owner_id, turn_config').eq('id', row.story_id).single();
  if (storyResult.error !== null) {
    throw new Error(`Failed to read story: ${storyResult.error.message}`);
  }

  try {
    const ownerId = storyResult.data.owner_id;
    if (!ownerId) throw new Error('Image generation requires a story owner.');
    if (!isIllustrationEnabled(storyResult.data.turn_config as Record<string, unknown> | null)) {
      throw new Error('Chapter illustration is disabled.');
    }
    if (freshPrompt === undefined) throw new Error('Image prompt provenance is unverified; regenerate from current public prose.');
    // Hidden between prompt writing and rendering: the prompt must not reach the image route.
    const chapterResult = await supabase.from('chapters').select('hidden_at, archived_at, rolled_back_at').eq('id', row.chapter_id).single();
    if (chapterResult.error !== null) throw new Error(`Failed to read chapter: ${chapterResult.error.message}`);
    if (!isLiveChapter(chapterResult.data)) throw new Error('Chapter is hidden; image not generated.');
    const prompt = projectImageRenderPrompt(freshPrompt);
    // Routes served by a local bridge (agy/) need no OpenRouter key.
    const keyless = needsNoOpenRouterKey(resolveModel('illustrator', storyResult.data.model_config as never).model);
    const apiKey = keyless ? '' : (await resolveUserApiKey(ownerId)).key;
    if (!keyless && apiKey.trim().length === 0) throw new Error('Image generation requires an API key.');
    const result = await generateImage(
      {
        openRouterApiKey: apiKey,
        videoProviderApiKey: '',
        usage: createUsageRecorder(row.story_id, ownerId),
        budget: createBudgetGuard(row.story_id, ownerId),
      },
      { modelConfig: storyResult.data.model_config as never, prompt, storyId: row.story_id },
    );

    const extension = result.contentType.split('/')[1] ?? 'png';
    const storagePath = `${row.story_id}/${row.chapter_id}/${chapterImageId}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, result.imageBytes, { contentType: result.contentType, upsert: true });

    if (uploadError !== null) {
      throw new Error(`Failed to upload chapter image: ${uploadError.message}`);
    }

    const { data: updated, error: updateError } = await supabase
      .from('chapter_images')
      .update({ status: 'complete', storage_path: storagePath, error: null })
      .eq('id', chapterImageId)
      .select(CHAPTER_IMAGE_COLUMNS)
      .single();

    if (updateError !== null) {
      throw new Error(`Failed to update chapter_images row: ${updateError.message}`);
    }

    return toChapterImageRecord(updated);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);

    const { data: updated, error: updateError } = await supabase
      .from('chapter_images')
      .update({ status: 'failed', error: message.slice(0, 2000) })
      .eq('id', chapterImageId)
      .select(CHAPTER_IMAGE_COLUMNS)
      .single();

    if (updateError !== null) {
      throw new Error(`Failed to update chapter_images row: ${updateError.message}`);
    }

    return toChapterImageRecord(updated);
  }
}
