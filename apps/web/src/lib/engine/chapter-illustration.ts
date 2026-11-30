import 'server-only';
import { isLiveChapter } from '@/lib/memory/live-chapters';

import { projectImageRenderPrompt } from '@/lib/engine/image-context';
import { withCharacterReferences } from '@/lib/engine/character-refs';
import { FAILED_PLACEHOLDER_PROMPT, STALE_QUEUED_MS } from '@/lib/engine/chapter-images-batch';
import { CHAPTER_IMAGE_ASPECT_RATIO, imageStyleSchema, readImageStyle, withImageStyle } from '@/lib/engine/image-style';
import { loadCharacterReferences } from '@/lib/engine/character-refs-loader';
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

/**
 * Owner/GM only. Sets the story's fixed art style (`turn_config.media.style`).
 * Empty input resets to the default (the key is removed). Throws on a style that
 * fails validation.
 */
export async function setImageStyle(storyId: string, userId: string, style: string): Promise<void> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const trimmed = style.trim();
  const parsed = trimmed.length === 0 ? null : imageStyleSchema.parse(trimmed);
  await mergeTurnConfig(storyId, (current) => {
    const { style: _previous, ...media } = (current.media ?? {}) as Record<string, unknown>;
    return { ...current, media: parsed === null ? media : { ...media, style: parsed } };
  });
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
export async function queueChapterIllustration(
  chapterId: string,
  storyId: string,
  prompts: readonly string[],
  options: { retry?: boolean } = {},
): Promise<void> {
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

  // Queue every row first, in story order, so the batch total is known up front
  // (a batch is the rows inserted within seconds of each other; see chapter-images-batch.ts).
  const queued: { id: string; prompt: string }[] = [];
  for (const rawPrompt of prompts) {
    const prompt = projectImageRenderPrompt(rawPrompt);
    const { data, error } = await supabase
      .from('chapter_images')
      .insert({
        chapter_id: chapterId,
        story_id: storyId,
        prompt,
        status: 'queued',
        // The marker tells a later pass this batch was already a re-run.
        ...(options.retry === true ? { error: RETRY_MARKER } : {}),
      })
      .select('id')
      .single();

    if (error !== null) {
      // Rows already queued must not stay queued forever: settle them as failed, then surface the error.
      await Promise.all(queued.map((q) => supabase
        .from('chapter_images')
        .update({ status: 'failed', error: 'Batch queueing failed.' })
        .eq('id', q.id)));
      throw new Error(`Failed to queue chapter image: ${error.message}`);
    }
    queued.push({ id: data.id, prompt });
  }

  // Render at most RENDER_CONCURRENCY at once; one row's failure never stops the others.
  let next = 0;
  let quotaReached = false;
  const settlementErrors: string[] = [];
  const worker = async () => {
    while (next < queued.length) {
      const item = queued[next++]!;
      if (quotaReached) {
        try {
          const { error } = await supabase.from('chapter_images').update({ status: 'failed', error: 'Skipped: image quota reached.' }).eq('id', item.id);
          if (error !== null) throw new Error(error.message);
        } catch (cause) {
          settlementErrors.push(`${item.id}: ${cause instanceof Error ? cause.message : String(cause)}`);
        }
        continue;
      }
      try {
        await renderChapterImage(item.id, item.prompt, () => { quotaReached = true; });
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        console.error('chapter image render failed', { id: item.id, message });
        // renderChapterImage throws before its own try block when a read fails; settle the row so it never stays queued.
        try {
          await supabase.from('chapter_images').update({ status: 'failed', error: message.slice(0, 2000) }).eq('id', item.id);
        } catch { /* best effort: the stale-queued cutoff in chapter-images-batch.ts covers the rest */ }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(RENDER_CONCURRENCY, queued.length) }, worker));
  if (settlementErrors.length > 0) throw new Error(`Failed to settle quota-skipped images: ${settlementErrors.join('; ')}`);
}

/** Images rendered at once for one chapter (matches the old Voice Lab prewarm). */
const RENDER_CONCURRENCY = 2;

/** Set on the `error` column of a queued row that belongs to a re-run batch (replaced when the row completes or fails). */
const RETRY_MARKER = 'Retry of a stalled image batch.';
const STALLED_ONCE_ERROR = 'Image generation stalled and was abandoned. Re-running once.';
const STALLED_TWICE_ERROR = 'Image generation stalled again after a retry. Use Generate images to try again.';

export const CHAPTER_BUSY_MESSAGE = 'Images for this chapter are already generating. Wait for them to finish.';

interface StatusRow {
  id: string;
  status: string;
  error: string | null;
  created_at?: string | null;
}

function isStaleQueued(row: StatusRow, nowMs: number): boolean {
  if (row.status !== 'queued' || typeof row.created_at !== 'string') return false;
  const created = Date.parse(row.created_at);
  return Number.isFinite(created) && nowMs - created > STALE_QUEUED_MS;
}

async function readStatusRows(chapterId: string): Promise<StatusRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.from('chapter_images').select('id, status, error, created_at').eq('chapter_id', chapterId);
  if (error !== null) throw new Error(`Failed to read chapter images: ${error.message}`);
  return (data ?? []) as StatusRow[];
}

/**
 * Settles queued rows older than STALE_QUEUED_MS (nothing is deleted). A stale
 * row that is not yet a retry becomes `failed` and asks for one re-run; a stale
 * row of a retry batch becomes `failed` for good ('exhausted').
 */
async function settleStaleQueued(chapterId: string): Promise<'none' | 'rerun' | 'exhausted'> {
  const supabase = createServiceRoleClient();
  const now = Date.now();
  let outcome: 'none' | 'rerun' | 'exhausted' = 'none';
  for (const row of await readStatusRows(chapterId)) {
    if (!isStaleQueued(row, now)) continue;
    const alreadyRetry = row.error === RETRY_MARKER;
    const { error } = await supabase
      .from('chapter_images')
      .update({ status: 'failed', error: alreadyRetry ? STALLED_TWICE_ERROR : STALLED_ONCE_ERROR })
      .eq('id', row.id);
    if (error !== null) throw new Error(`Failed to settle stalled image: ${error.message}`);
    if (alreadyRetry) outcome = 'exhausted';
    else if (outcome === 'none') outcome = 'rerun';
  }
  return outcome;
}

/**
 * True while images for the chapter are being generated: in this process, or a
 * queued row younger than the stale cutoff. Read-only; stale rows do not count.
 */
export async function isChapterGenerating(chapterId: string): Promise<boolean> {
  if (autoInFlight.has(chapterId)) return true;
  const now = Date.now();
  return (await readStatusRows(chapterId)).some((row) => row.status === 'queued' && !isStaleQueued(row, now));
}

function chapterBusyError(): Error {
  return Object.assign(new Error(CHAPTER_BUSY_MESSAGE), { name: 'ChapterBusyError' });
}

/** Owner/GM only. Regenerate from current public prose, never stored prompt strings. Refuses while a batch is in flight. */
export async function regenerateChapterImages(chapterId: string, userId: string): Promise<void> {
  const supabase = createServiceRoleClient();
  const { data: chapter, error } = await supabase.from('chapters').select('story_id').eq('id', chapterId).single();
  if (error !== null) throw new Error(`Failed to read chapter: ${error.message}`);
  await requireRole(chapter.story_id, userId, ['owner', 'gm']);
  if (autoInFlight.has(chapterId)) throw chapterBusyError();
  autoInFlight.add(chapterId);
  try {
    const stale = await settleStaleQueued(chapterId);
    if ((await readStatusRows(chapterId)).some((row) => row.status === 'queued')) throw chapterBusyError();
    await generateFreshPromptsAndQueue(chapterId, chapter.story_id, { retry: stale === 'rerun' });
  } finally {
    autoInFlight.delete(chapterId);
  }
}

/** Shared by the manual button and the automatic path: fresh prompts from public prose only, then queue. */
async function generateFreshPromptsAndQueue(chapterId: string, storyId: string, options: { retry?: boolean } = {}): Promise<void> {
  const supabase = createServiceRoleClient();
  const { generatePrompts } = await import('@/lib/engine/image-prompts');
  const prompts = await generatePrompts(chapterId, storyId);
  if (prompts === null) return;
  const { error: writeError } = await supabase.from('chapters').update({ image_prompts: toJson([...prompts]) }).eq('id', chapterId);
  if (writeError !== null) throw new Error(`Failed to write fresh image prompts: ${writeError.message}`);
  await queueChapterIllustration(chapterId, storyId, prompts, options);
}

/** Chapters whose automatic generation is running in this process (guards a concurrent double call). */
const autoInFlight = new Set<string>();

/**
 * Automatic generation after a chapter publishes. No-op unless the story's
 * illustration flag is on and the chapter has no queued or complete images yet.
 * Never throws: a failure only logs and never touches the chapter, turn or
 * submissions (project rule 2). The manual Regenerate button is unaffected.
 */
export async function autoIllustrateChapter(chapterId: string, storyId: string): Promise<void> {
  if (autoInFlight.has(chapterId)) return;
  autoInFlight.add(chapterId);
  try {
    const supabase = createServiceRoleClient();
    const { data: story, error: storyError } = await supabase.from('stories').select('turn_config').eq('id', storyId).single();
    if (storyError !== null) throw new Error(`Failed to read story turn_config: ${storyError.message}`);
    if (!isIllustrationEnabled(story.turn_config as Record<string, unknown> | null)) return;

    // A stalled queued row is re-run once; a stalled retry stays failed so the button path shows (no loop).
    const stale = await settleStaleQueued(chapterId);
    if (stale === 'exhausted') return;

    // A settled stalled row asked for its re-run: finished siblings of the partly done batch must not cancel it.
    if (stale !== 'rerun') {
      const existing = await readStatusRows(chapterId);
      if (existing.some((row) => row.status === 'queued' || row.status === 'complete')) return;
    }

    await generateFreshPromptsAndQueue(chapterId, storyId, { retry: stale === 'rerun' });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    console.error('auto chapter illustration failed', { chapterId, storyId, message });
    await recordAutoFailure(chapterId, storyId, message);
  } finally {
    autoInFlight.delete(chapterId);
  }
}

/** F2: when the automatic path fails before any image row exists, leave a failed row so the GM sees why. Best effort. */
async function recordAutoFailure(chapterId: string, storyId: string, message: string): Promise<void> {
  try {
    const supabase = createServiceRoleClient();
    if ((await readStatusRows(chapterId)).length > 0) return;
    await supabase
      .from('chapter_images')
      .insert({ chapter_id: chapterId, story_id: storyId, prompt: FAILED_PLACEHOLDER_PROMPT, status: 'failed', error: `Image generation failed: ${message}`.slice(0, 300) });
  } catch { /* best effort: never throws on the publish path */ }
}

/**
 * Renders one `chapter_images` row's image and uploads it to Storage.
 * Failure marks the row `failed` with the error; it never touches the
 * chapter, the prompt queue, or any other `chapter_images` row.
 */
export async function generateChapterImage(chapterImageId: string): Promise<ChapterImageRecord> {
  return renderChapterImage(chapterImageId);
}

async function renderChapterImage(chapterImageId: string, freshPrompt?: string, onQuota?: () => void): Promise<ChapterImageRecord> {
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
    // Reference images + a name line for the characters this prompt depicts; none found means the render is unchanged.
    const references = await loadCharacterReferences(row.story_id, row.chapter_id, prompt);
    // The story's fixed art style leads every prompt; name matching above ran on the scene alone.
    const styledPrompt = withImageStyle(readImageStyle(storyResult.data.turn_config), prompt);
    const result = await generateImage(
      {
        openRouterApiKey: apiKey,
        videoProviderApiKey: '',
        usage: createUsageRecorder(row.story_id, ownerId),
        budget: createBudgetGuard(row.story_id, ownerId),
      },
      {
        modelConfig: storyResult.data.model_config as never,
        prompt: withCharacterReferences(styledPrompt, references),
        aspectRatio: CHAPTER_IMAGE_ASPECT_RATIO,
        storyId: row.story_id,
        ...(references.length > 0 ? { referenceImages: references } : {}),
      },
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
    if (cause instanceof Error && 'status' in cause && cause.status === 429) onQuota?.();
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
