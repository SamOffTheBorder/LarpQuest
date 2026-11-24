/**
 * The single definition of a "live" chapter: not hidden by a GM, not archived,
 * not rolled back. A non-live chapter must never reach narrator context or
 * memory input, because the narrator can echo it into text players read.
 *
 * Used by: memory/retrieval.ts (vector-match exclusion), engine/turns.ts
 * (recent chapters), engine/chapter-revision.ts (prior chapters),
 * engine/memory-worker.ts (arc compaction input), engine/world-advisor.ts and
 * engine/world-authoring.ts (via live-chapter-prose.ts), and the image and
 * video paths (image-prompts.ts, chapter-illustration.ts, illustration-actions.ts,
 * generate-chapter-video.ts) through `isLiveChapter`. search.ts, share-links.ts
 * and export.ts apply their own equivalent filters and do not import this.
 */

export const NON_LIVE_CHAPTER_FILTER = 'hidden_at.not.is.null,archived_at.not.is.null,rolled_back_at.not.is.null';

interface LiveFilterable<T> {
  is(column: 'hidden_at' | 'archived_at' | 'rolled_back_at', value: null): T;
}

/** Restrict a chapters query to live chapters. */
export function onlyLiveChapters<T extends LiveFilterable<T>>(query: T): T {
  return query.is('hidden_at', null).is('archived_at', null).is('rolled_back_at', null);
}

/** True when the chapter row is live. */
export function isLiveChapter(row: {
  hidden_at?: string | null;
  archived_at?: string | null;
  rolled_back_at?: string | null;
}): boolean {
  return (row.hidden_at ?? null) === null && (row.archived_at ?? null) === null && (row.rolled_back_at ?? null) === null;
}

/**
 * True when an arc summary spans a non-live chapter. An arc summary compresses
 * a whole range, so one hidden or rolled-back chapter taints it: the arc is
 * excluded rather than risk its text carrying that chapter's content.
 */
export function arcTouchesNonLive(
  arc: { fromChapter: number; toChapter: number },
  nonLiveTurnNumbers: ReadonlySet<number>,
): boolean {
  for (const turn of nonLiveTurnNumbers) {
    if (turn >= arc.fromChapter && turn <= arc.toChapter) return true;
  }
  return false;
}
