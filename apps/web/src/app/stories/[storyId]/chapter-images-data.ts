import 'server-only';

import { assertMember } from '@/lib/engine/membership';
import { createServiceRoleClient } from '@/lib/supabase/server';

/** Long enough for a page left open while reading; short enough to bound a leaked URL. */
const IMAGE_URL_TTL_SECONDS = 3600;

export interface ChapterImageView {
  id: string;
  status: 'queued' | 'complete' | 'failed';
  url: string | null;
  /** Only ever filled for owner/GM; other members never receive failed or queued rows at all. */
  error: string | null;
}

export interface ChapterImageRow {
  id: string;
  chapter_id: string;
  status: string;
  storage_path: string | null;
  error: string | null;
  created_at: string;
}

/**
 * Pure assembly step. Rows for chapters outside `allowedChapterIds` are
 * dropped, so a member who cannot read a chapter never gets an image URL for
 * it. A failed row is hidden once a later attempt for the same chapter is
 * queued or complete (nothing is deleted; the row just stops cluttering).
 * Only owner/GM (`canSeeErrors`) get queued and failed rows; everyone else gets
 * finished images only, so error text never reaches a player's browser.
 */
export function buildChapterImageViews(
  allowedChapterIds: readonly string[],
  rows: readonly ChapterImageRow[],
  signedUrls: ReadonlyMap<string, string>,
  canSeeErrors: boolean,
): Map<string, ChapterImageView[]> {
  const allowed = new Set(allowedChapterIds);
  const byChapter = new Map<string, ChapterImageRow[]>();
  for (const row of rows) {
    if (!allowed.has(row.chapter_id)) continue;
    byChapter.set(row.chapter_id, [...(byChapter.get(row.chapter_id) ?? []), row]);
  }

  const views = new Map<string, ChapterImageView[]>();
  for (const [chapterId, chapterRows] of byChapter) {
    const ordered = [...chapterRows].sort((a, b) => a.created_at.localeCompare(b.created_at));
    const visible = ordered.filter(
      (row) => (canSeeErrors || row.status === 'complete') && (row.status !== 'failed' || !ordered.some((other) => other.status !== 'failed' && other.created_at > row.created_at)),
    );
    views.set(
      chapterId,
      visible.map((row) => {
        const status = row.status === 'complete' || row.status === 'failed' ? row.status : 'queued';
        const url = status === 'complete' && row.storage_path !== null ? (signedUrls.get(row.storage_path) ?? null) : null;
        return { id: row.id, status, url, error: status === 'failed' ? row.error : null };
      }),
    );
  }
  return views;
}

/** Whether a chapter's image list starts open: only the newest chapter does. */
export function imagesStartOpen(chapterId: string, newestChapterId: string | null): boolean {
  return newestChapterId !== null && chapterId === newestChapterId;
}

/**
 * Images for chapters the caller already may read. `chapters` must come from
 * `listChapters` (member-gated, hidden chapters removed for non-managers); the
 * membership check here is a second guard.
 */
export async function loadChapterImages(args: {
  storyId: string;
  userId: string;
  chapters: readonly { id: string }[];
  canSeeErrors: boolean;
}): Promise<Map<string, ChapterImageView[]>> {
  await assertMember(args.storyId, args.userId);
  const chapterIds = args.chapters.map((chapter) => chapter.id);
  if (chapterIds.length === 0) return new Map();

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('chapter_images')
    .select('id, chapter_id, status, storage_path, error, created_at')
    .eq('story_id', args.storyId)
    .in('chapter_id', chapterIds);
  if (error !== null) throw new Error(`Failed to read chapter images: ${error.message}`);

  const paths = data.flatMap((row) => (row.status === 'complete' && row.storage_path !== null ? [row.storage_path] : []));
  const signed = new Map<string, string>();
  if (paths.length > 0) {
    const result = await supabase.storage.from('chapter-images').createSignedUrls(paths, IMAGE_URL_TTL_SECONDS);
    if (result.error === null && result.data !== null) {
      result.data.forEach((entry, index) => {
        const path = paths[index];
        if (path !== undefined && entry.signedUrl) signed.set(path, entry.signedUrl);
      });
    }
  }
  return buildChapterImageViews(chapterIds, data, signed, args.canSeeErrors);
}
