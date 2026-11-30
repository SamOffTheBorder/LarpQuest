import { describe, expect, it } from 'vitest';

import { isAutoGenerating } from './auto-images';

const NOW = Date.parse('2026-11-25T12:00:00Z');

describe('isAutoGenerating', () => {
  it('is true for a fresh chapter with no images and illustration on', () => {
    expect(isAutoGenerating({ illustrationEnabled: true, imageCount: 0, publishedAt: '2026-11-25T11:58:00Z', now: NOW })).toBe(true);
  });

  it('is false when illustration is off, images exist, or the chapter is old', () => {
    expect(isAutoGenerating({ illustrationEnabled: false, imageCount: 0, publishedAt: '2026-11-25T11:58:00Z', now: NOW })).toBe(false);
    expect(isAutoGenerating({ illustrationEnabled: true, imageCount: 1, publishedAt: '2026-11-25T11:58:00Z', now: NOW })).toBe(false);
    expect(isAutoGenerating({ illustrationEnabled: true, imageCount: 0, publishedAt: '2026-11-25T10:00:00Z', now: NOW })).toBe(false);
  });
});
