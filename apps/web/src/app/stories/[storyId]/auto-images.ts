/** A chapter this recent with no images is assumed to still be generating automatically. */
export const AUTO_IMAGES_WINDOW_MS = 10 * 60 * 1000;

/** True while automatic generation is plausibly running: illustration on, no images yet, published moments ago. */
export function isAutoGenerating(args: {
  illustrationEnabled: boolean;
  imageCount: number;
  publishedAt: string;
  now?: number;
}): boolean {
  if (!args.illustrationEnabled || args.imageCount > 0) return false;
  const published = Date.parse(args.publishedAt);
  if (Number.isNaN(published)) return false;
  return (args.now ?? Date.now()) - published < AUTO_IMAGES_WINDOW_MS;
}
