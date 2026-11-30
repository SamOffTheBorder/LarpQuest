import { describe, expect, it } from 'vitest';

import { describeImageFailures } from './image-messages';

describe('describeImageFailures (F4)', () => {
  it('returns an empty string when nothing failed', () => {
    expect(describeImageFailures([])).toBe('');
  });

  it('names the reason, not just the count', () => {
    const text = describeImageFailures(['i1: larger than the 2 MB story limit']);
    expect(text).toBe('1 image could not be copied: larger than the 2 MB story limit.');
  });

  it('strips the id prefix, pluralises, and lists each distinct reason once', () => {
    const text = describeImageFailures([
      'a1: larger than the 2 MB story limit',
      'b2: larger than the 2 MB story limit',
      'c3: over the 8-image limit',
    ]);
    expect(text).toBe('3 images could not be copied: larger than the 2 MB story limit; over the 8-image limit.');
  });

  it('keeps a message that has no id prefix', () => {
    expect(describeImageFailures(['could not read the image'])).toBe('1 image could not be copied: could not read the image.');
  });
});
