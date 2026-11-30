import { describe, expect, it } from 'vitest';

import { DEFAULT_IMAGE_STYLE, MAX_IMAGE_STYLE_LENGTH, imageStyleSchema, readImageStyle, withImageStyle } from '@/lib/engine/image-style';

describe('image style', () => {
  it('defaults when nothing is stored', () => {
    expect(readImageStyle(null)).toBe(DEFAULT_IMAGE_STYLE);
    expect(readImageStyle({})).toBe(DEFAULT_IMAGE_STYLE);
    expect(readImageStyle({ media: {} })).toBe(DEFAULT_IMAGE_STYLE);
  });

  it('reads a trimmed stored style', () => {
    expect(readImageStyle({ media: { style: '  Soft watercolor ' } })).toBe('Soft watercolor');
  });

  it('falls back to the default for an invalid stored value', () => {
    expect(readImageStyle({ media: { style: 42 } })).toBe(DEFAULT_IMAGE_STYLE);
    expect(readImageStyle({ media: { style: '   ' } })).toBe(DEFAULT_IMAGE_STYLE);
    expect(readImageStyle({ media: { style: 'x'.repeat(MAX_IMAGE_STYLE_LENGTH + 1) } })).toBe(DEFAULT_IMAGE_STYLE);
  });

  it('validates length 1 to 300 after trimming', () => {
    expect(imageStyleSchema.safeParse('x'.repeat(MAX_IMAGE_STYLE_LENGTH)).success).toBe(true);
    expect(imageStyleSchema.safeParse('x'.repeat(MAX_IMAGE_STYLE_LENGTH + 1)).success).toBe(false);
    expect(imageStyleSchema.safeParse('  ').success).toBe(false);
  });

  it('prepends the style once, before the scene', () => {
    const out = withImageStyle('Ink wash.', 'a gate');
    expect(out).toBe('Art style: Ink wash.\nAspect ratio: 3:2 landscape.\n\na gate');
    expect(out.split('Art style:')).toHaveLength(2);
  });
});
