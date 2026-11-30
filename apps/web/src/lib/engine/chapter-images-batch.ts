/**
 * Latest-batch view of a chapter's images for the Voice Lab player. Pure (no server-only) so it is unit-testable.
 *
 * A batch is the rows `queueChapterIllustration` inserts in one call. No column is added, so batches are inferred
 * by chaining on the gap between neighbouring rows: walking back from the newest row, a row joins the batch when it
 * is within BATCH_GAP_MS of the row after it. Order within a batch is `created_at`, then `id`, which is story order
 * because rows are inserted in story order.
 */

/**
 * Largest created_at gap between neighbouring rows of one batch. New batches insert every row back to back
 * (milliseconds apart), but chapters illustrated before queue-first rendering inserted each row after the previous
 * render finished, about 90 s apart (see the "about 90 seconds each" note in illustration-actions.ts). 180 s is
 * twice that, so a slow render does not split an older chapter. The cost: a Regenerate pressed within 180 s of
 * the previous batch's last row joins it. Only a real batch id column fixes that (owner decision).
 */
export const BATCH_GAP_MS = 180_000;

/** A queued row older than this is treated as failed (a worker died or the server restarted mid-render). */
export const STALE_QUEUED_MS = 15 * 60_000;

/** Prompt of the single placeholder row left when a whole regenerate fails. It is never part of a batch. */
export const FAILED_PLACEHOLDER_PROMPT = 'Image generation failed';

export interface BatchRow {
  id: string;
  chapter_id: string;
  status: string;
  storage_path: string | null;
  created_at: string;
  prompt?: string | null;
}

export interface VoiceLabChapterImage {
  id: string;
  order: number;
  status: 'queued' | 'complete' | 'failed';
  url: string | null;
}

export interface VoiceLabChapterImages {
  images: VoiceLabChapterImage[];
  /** complete + failed. */
  done: number;
  total: number;
  failed: number;
}

function sortedByChapter(allowedChapterIds: readonly string[], rows: readonly BatchRow[]): Map<string, BatchRow[]> {
  const allowed = new Set(allowedChapterIds);
  const byChapter = new Map<string, BatchRow[]>();
  for (const row of rows) {
    if (!allowed.has(row.chapter_id)) continue;
    // The whole-failure placeholder must not become the "latest batch" and hide earlier complete images.
    if (row.prompt === FAILED_PLACEHOLDER_PROMPT && row.status === 'failed') continue;
    byChapter.set(row.chapter_id, [...(byChapter.get(row.chapter_id) ?? []), row]);
  }
  for (const [chapterId, list] of byChapter) {
    byChapter.set(chapterId, list.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)));
  }
  return byChapter;
}

/** The rows of each chapter's latest batch, in story order. */
export function latestBatchRows(allowedChapterIds: readonly string[], rows: readonly BatchRow[]): Record<string, BatchRow[]> {
  const out: Record<string, BatchRow[]> = {};
  for (const [chapterId, ordered] of sortedByChapter(allowedChapterIds, rows)) {
    let start = ordered.length - 1;
    while (start > 0 && Date.parse(ordered[start]!.created_at) - Date.parse(ordered[start - 1]!.created_at) <= BATCH_GAP_MS) start--;
    out[chapterId] = ordered.slice(start);
  }
  return out;
}

export function buildLatestBatches(
  allowedChapterIds: readonly string[],
  rows: readonly BatchRow[],
  signedUrls: ReadonlyMap<string, string>,
  nowMs: number = Date.now(),
): Record<string, VoiceLabChapterImages> {
  const out: Record<string, VoiceLabChapterImages> = {};
  for (const [chapterId, batch] of Object.entries(latestBatchRows(allowedChapterIds, rows))) {
    const images = batch.map((row, index): VoiceLabChapterImage => {
      let status: VoiceLabChapterImage['status'] = row.status === 'complete' || row.status === 'failed' ? row.status : 'queued';
      if (status === 'queued' && nowMs - Date.parse(row.created_at) > STALE_QUEUED_MS) status = 'failed';
      const url = status === 'complete' && row.storage_path !== null ? (signedUrls.get(row.storage_path) ?? null) : null;
      return { id: row.id, order: index, status, url };
    });
    const failed = images.filter((image) => image.status === 'failed').length;
    const complete = images.filter((image) => image.status === 'complete').length;
    out[chapterId] = { images, done: complete + failed, total: images.length, failed };
  }
  return out;
}

export function anyImageQueued(chapters: Record<string, VoiceLabChapterImages>): boolean {
  return Object.values(chapters).some((chapter) => chapter.done < chapter.total);
}
