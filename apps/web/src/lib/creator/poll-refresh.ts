import { publicPollSchema, type PublicPoll } from './public-view';

export interface PollRefreshState {
  phase: 'loading' | 'ready' | 'denied' | 'unavailable';
  poll: PublicPoll | null;
  delayMs: number;
}

export const initialPollRefresh: PollRefreshState = { phase: 'loading', poll: null, delayMs: 2000 };
export type PollRefreshResult = { kind: 'snapshot'; poll: unknown } | { kind: 'denied' } | { kind: 'failed' };

/** No scheduling or I/O: callers apply a response and schedule the next read. */
export function nextPollRefresh(state: PollRefreshState, result: PollRefreshResult): PollRefreshState {
  if (result.kind === 'denied') return { phase: 'denied', poll: null, delayMs: 10000 };
  if (result.kind === 'failed') return { ...state, phase: 'unavailable' };
  const parsed = publicPollSchema.safeParse(result.poll);
  const poll = parsed.success ? parsed.data : null;
  if (poll === null) {
    return { phase: 'ready', poll: state.poll === null ? null : { ...state.poll, status: 'closed' }, delayMs: 10000 };
  }
  return { phase: 'ready', poll, delayMs: poll.status === 'open' ? 2000 : 10000 };
}
