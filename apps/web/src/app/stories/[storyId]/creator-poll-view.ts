/**
 * What the poll controls offer, decided from the poll and the live turn.
 * Pure, so each rule is tested without rendering. The service and database
 * still make the final call; this only decides what the screen shows.
 */

export type PollViewPoll = {
  id: string;
  status: 'draft' | 'open' | 'closed' | 'cancelled';
  title: string;
  options: { id: string; text: string }[];
  tallies: { optionId: string; count: number }[];
  winning_option: string | null;
  submission_id: string | null;
};

/** Turn states in which the database refuses to start or confirm a poll. */
const BLOCKED_TURN_STATUSES: readonly string[] = ['locked', 'generating', 'validating', 'published'];

export const TURN_BLOCKED_TEXT =
  'The turn is locked or being generated, so a poll cannot be started or confirmed right now. Try again when the next turn opens.';

export type PollStage = 'none' | 'draft' | 'open' | 'closed' | 'confirmed' | 'cancelled';

export interface PollView {
  stage: PollStage;
  /** Why starting and confirming are blocked, or null. */
  blockedReason: string | null;
  canDraft: boolean;
  canStart: boolean;
  canClose: boolean;
  canCancel: boolean;
  showConfirm: boolean;
  /** Closed with a tie or no votes: the creator must pick an option. */
  needsChoice: boolean;
  /** The text the confirm box starts with, empty when a choice is needed. */
  winnerText: string;
}

export function turnBlockedReason(turnStatus: string | null): string | null {
  return turnStatus !== null && BLOCKED_TURN_STATUSES.includes(turnStatus) ? TURN_BLOCKED_TEXT : null;
}

export function pollView(poll: PollViewPoll | null, turnStatus: string | null): PollView {
  const blockedReason = turnBlockedReason(turnStatus);
  const noTurn = turnStatus === null;
  const none: PollView = {
    stage: 'none',
    blockedReason,
    canDraft: !noTurn && blockedReason === null,
    canStart: false,
    canClose: false,
    canCancel: false,
    showConfirm: false,
    needsChoice: false,
    winnerText: '',
  };
  if (poll === null || poll.status === 'cancelled') {
    return { ...none, stage: poll === null ? 'none' : 'cancelled' };
  }
  if (poll.status === 'draft') {
    return { ...none, stage: 'draft', canDraft: false, canStart: blockedReason === null, canCancel: true };
  }
  if (poll.status === 'open') {
    return { ...none, stage: 'open', canDraft: false, canClose: true, canCancel: true };
  }
  // closed
  if (poll.submission_id !== null) {
    return { ...none, stage: 'confirmed', canDraft: false };
  }
  const needsChoice = poll.winning_option === null;
  const winner = poll.options.find((option) => option.id === poll.winning_option);
  return {
    ...none,
    stage: 'closed',
    canDraft: false,
    showConfirm: blockedReason === null,
    needsChoice,
    winnerText: needsChoice ? '' : (winner?.text ?? ''),
  };
}

/** Tally count for an option, 0 when it has no row. */
export function countFor(poll: PollViewPoll, optionId: string): number {
  return poll.tallies.find((tally) => tally.optionId === optionId)?.count ?? 0;
}
