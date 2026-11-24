import { describe, expect, it } from 'vitest';
import { initialPollRefresh, nextPollRefresh, type PollRefreshState } from './poll-refresh';

const open = { title: 'First', options: [{ id: 'a', text: 'A' }], tallies: [{ optionId: 'a', count: 2 }], status: 'open' as const };
const closed = { ...open, status: 'closed' as const };
const ready = nextPollRefresh(initialPollRefresh, { kind: 'snapshot', poll: open });

describe('shared poll refresh transitions', () => {
  it('starts at two seconds and keeps open snapshots at two seconds', () => {
    expect(initialPollRefresh).toEqual({ phase: 'loading', poll: null, delayMs: 2000 });
    expect(ready).toEqual({ phase: 'ready', poll: open, delayMs: 2000 });
    expect(nextPollRefresh(ready, { kind: 'snapshot', poll: open })).toEqual(ready);
  });

  it.each([closed, null, { ...open, status: 'cancelled' }])('slows after terminal/empty snapshots and keeps the last result', (poll) => {
    const next = nextPollRefresh(ready, { kind: 'snapshot', poll });
    expect(next).toEqual({ phase: 'ready', poll: closed, delayMs: 10000 });
    expect(nextPollRefresh(next, { kind: 'snapshot', poll: null })).toEqual(next);
  });

  it('shows no poll when none has been seen yet', () => {
    expect(nextPollRefresh(initialPollRefresh, { kind: 'snapshot', poll: null }))
      .toEqual({ phase: 'ready', poll: null, delayMs: 10000 });
  });

  it.each(['loading', 'open', 'closed', 'empty', 'denied', 'failed'] as const)('finds a new poll after %s', (phase) => {
    const states: Record<typeof phase, PollRefreshState> = {
      loading: initialPollRefresh, open: ready,
      closed: nextPollRefresh(ready, { kind: 'snapshot', poll: closed }),
      empty: nextPollRefresh(initialPollRefresh, { kind: 'snapshot', poll: null }),
      denied: nextPollRefresh(ready, { kind: 'denied' }),
      failed: nextPollRefresh(ready, { kind: 'failed' }),
    };
    const next = { ...open, title: 'Next', options: [{ id: 'b', text: 'B' }] };
    expect(nextPollRefresh(states[phase], { kind: 'snapshot', poll: next }))
      .toEqual({ phase: 'ready', poll: next, delayMs: 2000 });
  });

  it.each([initialPollRefresh, ready, { phase: 'ready', poll: closed, delayMs: 10000 } as PollRefreshState])('denied clears immediately at every pace', (state) => {
    expect(nextPollRefresh(state, { kind: 'denied' })).toEqual({ phase: 'denied', poll: null, delayMs: 10000 });
  });

  it.each([initialPollRefresh, ready, { phase: 'ready', poll: closed, delayMs: 10000 } as PollRefreshState, { phase: 'denied', poll: null, delayMs: 10000 } as PollRefreshState])('failure keeps the current pace and content', (state) => {
    expect(nextPollRefresh(state, { kind: 'failed' })).toEqual({ ...state, phase: 'unavailable' });
  });
});
