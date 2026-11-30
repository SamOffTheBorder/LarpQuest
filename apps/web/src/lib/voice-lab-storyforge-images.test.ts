import { describe, expect, it } from 'vitest';
import {
  acceptSfImagesMessage,
  heldBeat,
  parseSfImages,
  placeImages,
  progressState,
  sceneImagesFromPlacement,
  STORYFORGE_IMAGES_MESSAGE,
} from '../../../../experiments/voice-lab/web/src/storyforgeImages';

const ch = { images: [{ id: 'a', order: 0, status: 'complete' as const, url: 'u' }], done: 1, total: 1, failed: 0 };
const good = { type: STORYFORGE_IMAGES_MESSAGE, storyId: 's1', chapters: { c1: ch } };
const win = {};

describe('placeImages', () => {
  it('uses every chosen beat when the counts match', () => {
    expect(placeImages(3, [9, 2, 5], 12)).toEqual([2, 5, 9]);
  });
  it('spreads images across the chapter instead of taking the first N chosen beats', () => {
    const chosen = Array.from({ length: 30 }, (_, i) => i * 3);
    const placed = placeImages(5, chosen, 90);
    expect(placed).toHaveLength(5);
    expect(placed[0]).toBe(0);
    expect(placed[4]).toBe(87);
    expect(placed[2]).toBeGreaterThan(30);
    expect(placed).toEqual([...placed].sort((a, b) => a - b));
    expect(placeImages(1, [4, 8, 20], 30)).toEqual([4]);
  });
  it('falls back to even spacing when too few beats were chosen', () => {
    expect(placeImages(4, [1], 12)).toEqual([0, 3, 6, 9]);
    expect(placeImages(3, [], 9)).toEqual([0, 3, 6]);
    expect(placeImages(5, [], 2)).toEqual([0, 1]);
    expect(placeImages(0, [1], 5)).toEqual([]);
  });
});

describe('player image helpers', () => {
  it('queued or failed slots leave no entry and the previous image is held', () => {
    const imgs = [
      { id: 'a', order: 0, status: 'complete' as const, url: 'ua' },
      { id: 'b', order: 1, status: 'queued' as const, url: null },
    ];
    const scene = sceneImagesFromPlacement(imgs, [2, 6]);
    expect(scene).toEqual({ 2: ['ua'] });
    expect(heldBeat(1, [2, 6], scene)).toBe(-1);
    expect(heldBeat(4, [2, 6], scene)).toBe(2);
    expect(heldBeat(9, [2, 6], scene)).toBe(2);
    expect(heldBeat(-1, [2, 6], scene)).toBe(-1);
  });
  it('progress counts failed as done and hides once finished', () => {
    expect(progressState({ done: 2, total: 5, failed: 1 })).toMatchObject({ visible: true, label: 'Images 2 / 5', failedNote: '1 failed' });
    expect(progressState({ done: 5, total: 5, failed: 0 })).toMatchObject({ visible: false, failedNote: null });
    expect(progressState(null).visible).toBe(false);
  });
});

describe('acceptSfImagesMessage', () => {
  const expected = { origin: 'http://localhost:3100', source: win, storyId: 's1' };
  it('accepts a valid message from the host', () => {
    expect(acceptSfImagesMessage({ origin: expected.origin, source: win, data: good }, expected)).toEqual({ c1: ch });
  });
  it('rejects wrong origin, wrong source, wrong story, wrong type and malformed payloads', () => {
    expect(acceptSfImagesMessage({ origin: 'http://evil.test', source: win, data: good }, expected)).toBeNull();
    expect(acceptSfImagesMessage({ origin: expected.origin, source: {}, data: good }, expected)).toBeNull();
    expect(acceptSfImagesMessage({ origin: expected.origin, source: null, data: good }, { ...expected, source: null })).toBeNull();
    expect(acceptSfImagesMessage({ origin: expected.origin, source: win, data: { ...good, storyId: 's2' } }, expected)).toBeNull();
    expect(acceptSfImagesMessage({ origin: expected.origin, source: win, data: { ...good, type: 'other' } }, expected)).toBeNull();
    expect(acceptSfImagesMessage({ origin: expected.origin, source: win, data: { ...good, chapters: { c1: { ...ch, done: 'x' } } } }, expected)).toBeNull();
    expect(parseSfImages([])).toBeNull();
  });
});
