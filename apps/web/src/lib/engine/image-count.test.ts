import { describe, expect, it } from 'vitest';
import { imageCountForChapter, MAX_CHAPTER_IMAGES } from '@/lib/engine/image-count';

describe('imageCountForChapter', () => {
  it('floors at 3 with no player characters', () => expect(imageCountForChapter(0)).toBe(3));
  it('floors at 3 with one player character', () => expect(imageCountForChapter(1)).toBe(3));
  it('is player characters plus two', () => expect(imageCountForChapter(4)).toBe(6));
  it('caps at the named maximum', () => {
    expect(imageCountForChapter(50)).toBe(MAX_CHAPTER_IMAGES);
    expect(MAX_CHAPTER_IMAGES).toBe(6);
  });
  it('treats bad input as zero', () => {
    expect(imageCountForChapter(-3)).toBe(3);
    expect(imageCountForChapter(Number.NaN)).toBe(3);
  });
});
