/** Story-level chapter output shapes. This module is intentionally pure so
 * server code and creation/settings UI can share the same vocabulary. */
export const CHAPTER_FORMATS = ['standard', 'campaign'] as const;
export type ChapterFormat = (typeof CHAPTER_FORMATS)[number];
export const DEFAULT_CHAPTER_FORMAT: ChapterFormat = 'standard';

export function registeredChapterFormats(): readonly ChapterFormat[] {
  return CHAPTER_FORMATS;
}

/** Read one optional `turn_config.chapter_format` key without asserting the
 * rest of the opaque jsonb shape. Malformed and historical values degrade to
 * `standard`. */
export function readChapterFormat(turnConfig: unknown): ChapterFormat {
  if (turnConfig === null || typeof turnConfig !== 'object') {
    return DEFAULT_CHAPTER_FORMAT;
  }

  const value = (turnConfig as Record<string, unknown>).chapter_format;
  return value === 'campaign' ? 'campaign' : DEFAULT_CHAPTER_FORMAT;
}
