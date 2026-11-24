import { describe, expect, it } from 'vitest';

import { pollView, type PollViewPoll } from './creator-poll-view';
import { canApprove, showCreatorPanel } from './creator-visibility';

function poll(overrides: Partial<PollViewPoll>): PollViewPoll {
  return {
    id: 'p',
    status: 'closed',
    title: 'T',
    options: [
      { id: 'o_a', text: 'Left' },
      { id: 'o_b', text: 'Right' },
    ],
    tallies: [
      { optionId: 'o_a', count: 3 },
      { optionId: 'o_b', count: 1 },
    ],
    winning_option: 'o_a',
    submission_id: null,
    ...overrides,
  };
}

describe('showCreatorPanel', () => {
  it.each(['owner', 'gm', 'player'])('shows for %s when the account switch is on', (role) => {
    expect(showCreatorPanel(true, role)).toBe(true);
  });
  it.each(['owner', 'gm', 'player'])('hides for %s when the account switch is off', (role) => {
    expect(showCreatorPanel(false, role)).toBe(false);
  });
  it('never shows for a spectator or a non-member', () => {
    expect(showCreatorPanel(true, 'spectator')).toBe(false);
    expect(showCreatorPanel(true, null)).toBe(false);
    expect(showCreatorPanel(false, 'spectator')).toBe(false);
  });
  it('only owner and GM can approve', () => {
    expect(canApprove('owner')).toBe(true);
    expect(canApprove('gm')).toBe(true);
    expect(canApprove('player')).toBe(false);
    expect(canApprove('spectator')).toBe(false);
  });
});

describe('pollView', () => {
  it('offers a new poll on an open turn and none on a locked one, with the reason', () => {
    expect(pollView(null, 'open')).toMatchObject({ stage: 'none', canDraft: true, blockedReason: null });
    const locked = pollView(null, 'locked');
    expect(locked.canDraft).toBe(false);
    expect(locked.blockedReason).toContain('locked');
  });

  it('blocks starting a draft on a locked or generating turn', () => {
    const draft = poll({ status: 'draft' });
    expect(pollView(draft, 'open').canStart).toBe(true);
    expect(pollView(draft, 'locked').canStart).toBe(false);
    expect(pollView(draft, 'generating').blockedReason).not.toBeNull();
  });

  it('an open poll can be closed early or cancelled', () => {
    expect(pollView(poll({ status: 'open' }), 'open')).toMatchObject({ stage: 'open', canClose: true, canCancel: true });
  });

  it('a closed poll with a winner offers confirm with the winning text', () => {
    expect(pollView(poll({}), 'open')).toMatchObject({
      stage: 'closed',
      showConfirm: true,
      needsChoice: false,
      winnerText: 'Left',
      canCancel: false,
    });
  });

  it('a tie or no votes requires a choice and starts with empty text', () => {
    const tie = pollView(poll({ winning_option: null }), 'open');
    expect(tie).toMatchObject({ needsChoice: true, showConfirm: true, winnerText: '' });
  });

  it('confirm is blocked while the turn is locked', () => {
    const view = pollView(poll({}), 'locked');
    expect(view.showConfirm).toBe(false);
    expect(view.blockedReason).not.toBeNull();
  });

  it('a cancelled poll shows no confirm and allows a new draft', () => {
    expect(pollView(poll({ status: 'cancelled', winning_option: null }), 'open')).toMatchObject({
      stage: 'cancelled',
      showConfirm: false,
      canDraft: true,
    });
  });

  it('a confirmed poll is read-only', () => {
    expect(pollView(poll({ submission_id: 's1' }), 'open')).toMatchObject({
      stage: 'confirmed',
      showConfirm: false,
      canClose: false,
      canCancel: false,
      canDraft: false,
    });
  });
});
