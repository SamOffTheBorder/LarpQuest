import { z } from 'zod';

/**
 * One art style per story, stored at `stories.turn_config.media.style`. It is
 * prepended to every image prompt at render time so the look stays fixed from
 * image to image; the prompt summarizer is told to describe the scene only.
 * The default is a single string, not a choice made by genre or media type.
 */
export const DEFAULT_IMAGE_STYLE = 'Manga-style black-and-white ink illustration with screentone shading';

export const CHAPTER_IMAGE_ASPECT_RATIO = '3:2';

export const MAX_IMAGE_STYLE_LENGTH = 300;

export const imageStyleSchema = z.string().trim().min(1).max(MAX_IMAGE_STYLE_LENGTH);

/** The story's style, or the default when none is stored or the stored value is invalid. */
export function readImageStyle(turnConfig: unknown): string {
  if (turnConfig === null || typeof turnConfig !== 'object') return DEFAULT_IMAGE_STYLE;
  const media = (turnConfig as Record<string, unknown>).media;
  if (media === null || typeof media !== 'object') return DEFAULT_IMAGE_STYLE;
  const parsed = imageStyleSchema.safeParse((media as Record<string, unknown>).style);
  return parsed.success ? parsed.data : DEFAULT_IMAGE_STYLE;
}

/** Puts the style at the start of the scene prompt, once. */
export function withImageStyle(style: string, scenePrompt: string): string {
  return `Art style: ${style.trim().replace(/[.\s]+$/, '')}.\nAspect ratio: ${CHAPTER_IMAGE_ASPECT_RATIO} landscape.\n\n${scenePrompt}`;
}
