import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/stories/[storyId]/actions', () => ({ openTurnAction: async () => ({ status: 'idle' }) }));
vi.mock('@/app/stories/[storyId]/settings-actions', () => ({
  applyRecommendedModelFallbackAction: async () => ({ status: 'success' }),
}));
vi.mock('@/app/stories/[storyId]/delete-failed-turn-button', () => ({
  DeleteFailedTurnButton: () => null,
}));
vi.mock('@/app/stories/[storyId]/submission-form', () => ({ SubmissionForm: () => null }));
vi.mock('@/lib/realtime/presence', () => ({
  useStoryPresence: () => [],
  useTurnPresence: () => ({ totalClaimed: 0, waitingOn: 0 }),
}));

import {
  estimateRemainingMs,
  formatDuration,
  parseGenerationStreamFrames,
} from './turn-panel';

describe('chapter generation progress helpers', () => {
  it('keeps an incomplete SSE event buffered and exposes a completed duration event', () => {
    const partial = parseGenerationStreamFrames('data: {"type":"started"}\n\ndata: {"type":"do');
    expect(partial.events).toEqual([{ type: 'started' }]);
    expect(partial.remainder).toBe('data: {"type":"do');

    const completed = parseGenerationStreamFrames(
      `${partial.remainder}ne","chapterId":"chapter-1","turnNumber":1,"generationDurationMs":4321}\n\n`,
    );
    expect(completed.events).toEqual([
      { type: 'done', chapterId: 'chapter-1', turnNumber: 1, generationDurationMs: 4321 },
    ]);
  });

  it('uses an advisory baseline when there is no recorded chapter duration', () => {
    expect(estimateRemainingMs(30_000, '', [])).toBe(90_000);
    expect(formatDuration(4_321)).toBe('4s');
  });
});
