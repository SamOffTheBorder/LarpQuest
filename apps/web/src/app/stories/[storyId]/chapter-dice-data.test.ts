import { expect, it, vi } from 'vitest';

const read = vi.hoisted(() => vi.fn());
vi.mock('@/lib/engine/dice', () => ({ listDiceRollsByTurn: read }));
import { loadChapterDiceData } from './chapter-dice-data';

it('maps nonempty receipts to safe chapter views and omits empty chapters', async () => {
  const event = { actorId: 'actor', createdAt: 'time', publicReason: null, protected: 'EVENT_SECRET' };
  read.mockResolvedValue(new Map([['turn', [
    { kind: 'hidden', id: 'hidden', events: [event], protected: 'HIDDEN_SECRET' },
    { kind: 'receipt', id: 'full', createdAt: 'time', events: [event], overrides: [], modifiers: [], notation: '1d6', faces: [3], total: 3, successCount: null, target: null, difficulty: null, outcome: null, overrideHead: null, hidden: false, protected: 'FULL_SECRET' },
  ]]]));
  const result = await loadChapterDiceData({ storyId: 'story', userId: 'viewer', chapters: [{ id: 'chapter', turnId: 'turn' }, { id: 'legacy', turnId: null }, { id: 'empty', turnId: 'empty-turn' }], members: [{ userId: 'actor', username: 'Name', role: 'role' }] });
  expect([...result.keys()]).toEqual(['chapter']);
  expect(result.get('chapter')?.map(roll => roll.kind)).toEqual(['hidden', 'receipt']);
  expect(result.get('chapter')?.[0]?.events[0]?.actor).toBe('Name');
  expect(JSON.stringify([...result])).not.toMatch(/HIDDEN_SECRET|FULL_SECRET|EVENT_SECRET|actorId/);
  expect(read).toHaveBeenCalledWith('story', 'viewer', ['turn', 'empty-turn']);
});
