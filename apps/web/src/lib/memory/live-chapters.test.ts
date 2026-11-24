import { describe, expect, it } from 'vitest';
import { arcTouchesNonLive, isLiveChapter, onlyLiveChapters } from '@/lib/memory/live-chapters';
import { assembleContext, type ContextChapter } from '@/lib/engine/context';

/** Minimal in-memory chapters table honouring `.is(col, null)` like PostgREST. */
type Row = { turn_number: number; prose: string; hidden_at?: string | null; archived_at?: string | null; rolled_back_at?: string | null };
function fakeQuery(rows: Row[]) {
  const nulls: string[] = [];
  const q = {
    is(column: 'hidden_at' | 'archived_at' | 'rolled_back_at', value: null) {
      if (value === null) nulls.push(column);
      return q;
    },
    result: () => rows.filter((r) => nulls.every((c) => (r[c as keyof Row] ?? null) === null)),
  };
  return q;
}

const rows: Row[] = [
  { turn_number: 1, prose: 'VISIBLE one' },
  { turn_number: 2, prose: 'HIDDEN two', hidden_at: '2026-01-01' },
  { turn_number: 3, prose: 'ROLLED three', rolled_back_at: '2026-01-01' },
  { turn_number: 4, prose: 'ARCHIVED four', archived_at: '2026-01-01' },
  { turn_number: 5, prose: 'VISIBLE five' },
];

describe('live chapter definition', () => {
  it('onlyLiveChapters keeps visible chapters and drops hidden, rolled-back and archived', () => {
    const live = onlyLiveChapters(fakeQuery(rows)).result();
    expect(live.map((r) => r.turn_number)).toEqual([1, 5]);
  });

  it('recent-chapters fallback obeys the rule: only live chapters reach assembled context', () => {
    const recentChapters: ContextChapter[] = onlyLiveChapters(fakeQuery(rows))
      .result()
      .map((r) => ({ turnNumber: r.turn_number, prose: r.prose }));
    const { prompt } = assembleContext({
      story: { title: 'T', toneDirectives: 'x', worldLedger: {} },
      turn: { turnNumber: 6, mode: 'freeform', sceneSetup: 's' },
      entities: [],
      recentChapters,
      submissions: [{ entityName: 'Aya', content: 'Look.' }],
    });
    expect(prompt).toContain('VISIBLE one');
    expect(prompt).toContain('VISIBLE five');
    expect(prompt).not.toContain('HIDDEN two');
    expect(prompt).not.toContain('ROLLED three');
    expect(prompt).not.toContain('ARCHIVED four');
  });

  it('isLiveChapter and arcTouchesNonLive agree with the definition', () => {
    expect(isLiveChapter({})).toBe(true);
    expect(isLiveChapter({ hidden_at: 'x' })).toBe(false);
    expect(isLiveChapter({ rolled_back_at: 'x' })).toBe(false);
    expect(isLiveChapter({ archived_at: 'x' })).toBe(false);
    expect(arcTouchesNonLive({ fromChapter: 1, toChapter: 12 }, new Set([12]))).toBe(true);
    expect(arcTouchesNonLive({ fromChapter: 1, toChapter: 12 }, new Set([13]))).toBe(false);
  });
});
