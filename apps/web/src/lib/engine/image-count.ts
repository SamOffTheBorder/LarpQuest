/** Fewest images a chapter gets, even with no player characters (0 + 2 would be 2). */
export const MIN_CHAPTER_IMAGES = 3;
/** Safety cap on images per chapter, so a big cast cannot run up image cost. */
export const MAX_CHAPTER_IMAGES = 6;
/** Images beyond one per player character. */
export const EXTRA_CHAPTER_IMAGES = 2;

/** One image per player character plus two more, floored at 3 and capped at 6. */
export function imageCountForChapter(playerCharacterCount: number): number {
  const pcs = Number.isFinite(playerCharacterCount) ? Math.max(0, Math.floor(playerCharacterCount)) : 0;
  return Math.min(MAX_CHAPTER_IMAGES, Math.max(MIN_CHAPTER_IMAGES, pcs + EXTRA_CHAPTER_IMAGES));
}
