import { describe, expect, it } from 'vitest';

import {
  dirtyDraftKeys,
  draftsForTurn,
  emptyDrafts,
  withDraft,
  withoutDrafts,
} from '@/app/stories/[storyId]/turn-panel-drafts';

describe('turn panel drafts', () => {
  it('reads as empty for a different turn so old text cannot carry over', () => {
    const typed = withDraft(emptyDrafts, 'turn-1', 'char-1', 'I attack');
    expect(draftsForTurn(typed, 'turn-1')).toEqual({ 'char-1': 'I attack' });
    expect(draftsForTurn(typed, 'turn-2')).toEqual({});
    expect(draftsForTurn(typed, null)).toEqual({});
  });

  it('starts a fresh map when the first edit of a new turn arrives', () => {
    const old = withDraft(emptyDrafts, 'turn-1', 'char-1', 'old text');
    const next = withDraft(old, 'turn-2', 'char-2', 'new text');
    expect(next).toEqual({ turnId: 'turn-2', texts: { 'char-2': 'new text' } });
  });

  it('drops saved keys only for the matching turn', () => {
    const state = withDraft(withDraft(emptyDrafts, 'turn-1', 'a', 'x'), 'turn-1', 'b', 'y');
    expect(withoutDrafts(state, 'turn-1', ['a']).texts).toEqual({ b: 'y' });
    expect(withoutDrafts(state, 'turn-2', ['a'])).toBe(state);
  });

  it('compares trimmed text against the saved content', () => {
    const forms = [
      { key: 'a', saved: { content: 'run' } },
      { key: 'b', saved: null },
      { key: 'c', saved: { content: 'hide' } },
      { key: 'd', saved: null },
    ];
    const dirty = dirtyDraftKeys({ a: 'run  \n', b: '   ', c: 'hide now', d: 'x' }, forms);
    expect(dirty).toEqual(['c', 'd']);
  });

  it('ignores forms the user never touched', () => {
    expect(dirtyDraftKeys({}, [{ key: 'a', saved: { content: 'run' } }])).toEqual([]);
  });
});
