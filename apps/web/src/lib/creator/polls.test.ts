import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  rpcCalls: [] as { name: string; args: Record<string, unknown> }[],
  rpcResults: {} as Record<string, unknown>,
  access: { allowed: true } as { allowed: boolean; reasons?: string[] },
  settings: null as unknown,
  confirm: { outcome: 'success', submission: { id: 'sub-1' } } as Record<string, unknown>,
  confirmCalls: [] as unknown[][],
  rateCalls: [] as unknown[][],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      state.rpcCalls.push({ name, args });
      return Promise.resolve({ data: state.rpcResults[name] ?? { outcome: 'success', poll: null }, error: null });
    },
  }),
}));
vi.mock('./settings', () => ({
  getCreatorAccess: () => Promise.resolve(state.access),
  getCreatorSettings: () => Promise.resolve(state.settings),
}));
vi.mock('@/lib/rate-limit', () => ({
  assertWithinRateLimit: (...args: unknown[]) => {
    state.rateCalls.push(args);
    return Promise.resolve();
  },
}));
vi.mock('@/lib/engine/turns', () => ({
  confirmCreatorPoll: (...args: unknown[]) => {
    state.confirmCalls.push(args);
    return Promise.resolve(state.confirm);
  },
}));

import { VIEWER_POLLS_PLUGIN } from './registry';
import {
  PollValidationError,
  cancelPoll,
  castVote,
  closePoll,
  confirmPoll,
  createPollDraft,
  readPollForCreator,
  readPollSnapshot,
  startPoll,
  validateDuration,
  validatePollContent,
} from './polls';

const STORY = 'story-1';
const ACTOR = 'actor-1';

function closedPoll(overrides: Record<string, unknown> = {}) {
  return {
    outcome: 'ok',
    poll: {
      id: 'poll-1',
      status: 'closed',
      title: 'Which way?',
      options: [
        { id: 'o1', text: 'Left' },
        { id: 'o2', text: 'Right' },
      ],
      tallies: [
        { optionId: 'o1', count: 2 },
        { optionId: 'o2', count: 1 },
      ],
      require_sign_in: false,
      closes_at: '2026-01-01T00:00:00Z',
      server_time: '2026-01-01T00:01:00Z',
      creator_id: ACTOR,
      story_id: STORY,
      turn_id: 'turn-1',
      entity_id: 'ent-1',
      winning_option: 'o1',
      submission_id: null,
      ...overrides,
    },
  };
}

beforeEach(() => {
  state.rpcCalls = [];
  state.rpcResults = {};
  state.access = { allowed: true };
  state.settings = null;
  state.confirm = { outcome: 'success', submission: { id: 'sub-1' } };
  state.confirmCalls = [];
  state.rateCalls = [];
});

describe('validatePollContent', () => {
  it('trims the title and options and gives each option an opaque distinct id', () => {
    const valid = validatePollContent('  Which way?  ', [' Left ', 'Right']);
    expect(valid.title).toBe('Which way?');
    expect(valid.options.map((o) => o.text)).toEqual(['Left', 'Right']);
    expect(new Set(valid.options.map((o) => o.id)).size).toBe(2);
  });

  it('rejects an empty or over-long title', () => {
    expect(() => validatePollContent('   ', ['a', 'b'])).toThrow(PollValidationError);
    expect(() => validatePollContent('x'.repeat(201), ['a', 'b'])).toThrow(PollValidationError);
    expect(() => validatePollContent('x'.repeat(200), ['a', 'b'])).not.toThrow();
  });

  it('requires 2 to 5 options', () => {
    expect(() => validatePollContent('t', ['a'])).toThrow(PollValidationError);
    expect(() => validatePollContent('t', ['a', 'b', 'c', 'd', 'e', 'f'])).toThrow(PollValidationError);
    expect(() => validatePollContent('t', ['a', 'b', 'c', 'd', 'e'])).not.toThrow();
    expect(() => validatePollContent('t', 'nope')).toThrow(PollValidationError);
  });

  it('rejects empty, over-long and duplicate options', () => {
    expect(() => validatePollContent('t', ['a', ' '])).toThrow(PollValidationError);
    expect(() => validatePollContent('t', ['a', 'x'.repeat(201)])).toThrow(PollValidationError);
    expect(() => validatePollContent('t', ['Same', ' same '])).toThrow(PollValidationError);
  });
});

describe('validateDuration', () => {
  it('accepts whole seconds from 15 to 1800 only', () => {
    expect(validateDuration(15)).toBe(15);
    expect(validateDuration(1800)).toBe(1800);
    for (const bad of [14, 1801, 30.5, NaN, '60', null]) {
      expect(() => validateDuration(bad)).toThrow(PollValidationError);
    }
  });
});

describe('createPollDraft', () => {
  it('validates before any database call and passes the actor as creator', async () => {
    await expect(createPollDraft(STORY, ACTOR, { turnId: 't', entityId: 'e', title: '', options: ['a', 'b'] })).rejects.toThrow(
      PollValidationError,
    );
    expect(state.rpcCalls).toHaveLength(0);
    await createPollDraft(STORY, ACTOR, { turnId: 't', entityId: 'e', title: 'T', options: ['a', 'b'] });
    expect(state.rpcCalls[0]?.name).toBe('create_creator_poll_draft');
    expect(state.rpcCalls[0]?.args.p_creator_id).toBe(ACTOR);
  });

  it('returns refused_access without calling the database when access is missing', async () => {
    state.access = { allowed: false, reasons: ['not_a_member'] };
    const result = await createPollDraft(STORY, ACTOR, { turnId: 't', entityId: 'e', title: 'T', options: ['a', 'b'] });
    expect(result).toEqual({ outcome: 'refused_access', reasons: ['not_a_member'] });
    expect(state.rpcCalls).toHaveLength(0);
  });
});

describe('startPoll', () => {
  it('applies the creator_poll_start rate limit keyed by the actor and story and uses the plugin default duration', async () => {
    await startPoll(STORY, ACTOR, 'poll-1');
    expect(state.rateCalls).toEqual([['creator_poll_start', `${ACTOR}:${STORY}`]]);
    expect(state.rpcCalls[0]?.name).toBe('open_creator_poll');
    expect(state.rpcCalls[0]?.args.p_duration_seconds).toBe(60);
    expect(state.rpcCalls[0]?.args.p_require_sign_in).toBe(false);
  });

  it('takes duration and sign-in mode from the member settings when stored', async () => {
    state.settings = { settings: { plugins: { [VIEWER_POLLS_PLUGIN]: { defaultDurationSeconds: 120, requireSignIn: true } } } };
    await startPoll(STORY, ACTOR, 'poll-1');
    expect(state.rpcCalls[0]?.args.p_duration_seconds).toBe(120);
    expect(state.rpcCalls[0]?.args.p_require_sign_in).toBe(true);
  });

  it('rejects an out-of-range duration before the rate limit or database', async () => {
    await expect(startPoll(STORY, ACTOR, 'poll-1', { durationSeconds: 5 })).rejects.toThrow(PollValidationError);
    expect(state.rateCalls).toHaveLength(0);
    expect(state.rpcCalls).toHaveLength(0);
  });
});

describe('cancelPoll', () => {
  it('needs only ownership: no access check', async () => {
    state.access = { allowed: false, reasons: ['flag_off'] };
    await cancelPoll(STORY, ACTOR, 'poll-1');
    expect(state.rpcCalls[0]?.name).toBe('cancel_creator_poll');
  });
});

describe('F2: every poll action carries the story id', () => {
  it('passes p_story_id to open, close, cancel and the creator read', async () => {
    await startPoll(STORY, ACTOR, 'poll-1');
    await closePoll(STORY, ACTOR, 'poll-1');
    await cancelPoll(STORY, ACTOR, 'poll-1');
    await readPollForCreator(STORY, ACTOR, 'poll-1');
    expect(state.rpcCalls.map((c) => c.name)).toEqual([
      'open_creator_poll',
      'close_creator_poll',
      'cancel_creator_poll',
      'read_creator_poll_for_creator',
    ]);
    for (const call of state.rpcCalls) expect(call.args.p_story_id).toBe(STORY);
  });

  it('confirm reads the poll with the story id before confirming', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll();
    await confirmPoll(STORY, ACTOR, 'poll-1');
    expect(state.rpcCalls[0]?.args.p_story_id).toBe(STORY);
  });
});

describe('F6: a poll whose turn or entity was deleted', () => {
  it('reads and cancels with null turn_id and entity_id', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll({ turn_id: null, entity_id: null });
    state.rpcResults.cancel_creator_poll = closedPoll({ turn_id: null, entity_id: null, status: 'cancelled' });
    expect((await readPollForCreator(STORY, ACTOR, 'poll-1')).poll?.turn_id).toBeNull();
    expect((await cancelPoll(STORY, ACTOR, 'poll-1')).poll?.status).toBe('cancelled');
  });

  it('refuses to confirm when the entity is gone', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll({ entity_id: null });
    expect(await confirmPoll(STORY, ACTOR, 'poll-1')).toEqual({ outcome: 'refused_poll' });
    expect(state.confirmCalls).toHaveLength(0);
  });
});

const S_STORY = '11111111-1111-4111-8111-111111111111';
const S_CREATOR = '22222222-2222-4222-8222-222222222222';
const S_USER = '44444444-4444-4444-8444-444444444444';
const S_BROWSER = 'A'.repeat(32);

/** The exact public poll JSON the SQL functions produce (eight keys). */
function publicPoll(overrides: Record<string, unknown> = {}) {
  return {
    id: 'poll-1',
    status: 'open',
    title: 'Which way?',
    options: [
      { id: 'a', text: 'Left' },
      { id: 'b', text: 'Right' },
    ],
    tallies: [
      { count: 1, optionId: 'a' },
      { count: 0, optionId: 'b' },
    ],
    require_sign_in: false,
    closes_at: '2026-01-01T00:01:00Z',
    server_time: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('castVote', () => {
  const original = process.env.CREATOR_SESSION_SECRET;
  beforeEach(() => {
    process.env.CREATOR_SESSION_SECRET = 'test-secret-that-is-at-least-thirty-two-chars';
    state.rpcResults.read_creator_poll_snapshot = { outcome: 'ok', poll: publicPoll() };
  });
  afterEach(() => {
    if (original === undefined) delete process.env.CREATOR_SESSION_SECRET;
    else process.env.CREATOR_SESSION_SECRET = original;
  });

  const anon: { browserId: string | null; userId: string | null } = { browserId: S_BROWSER, userId: null };
  const vote = (voter = anon) => castVote('poll-1', S_STORY, S_CREATOR, voter, 'a');

  it('F1: parses the exact JSON the database returns and gives the four-key public view', async () => {
    state.rpcResults.cast_creator_poll_vote = { outcome: 'success', poll: publicPoll() };
    const result = await vote();
    expect(result.outcome).toBe('success');
    expect(Object.keys(result.poll ?? {}).sort()).toEqual(['options', 'status', 'tallies', 'title']);
  });

  it('F1: handles outcomes that carry no poll, and never throws on a result it cannot parse', async () => {
    for (const outcome of ['sign_in_required', 'invalid_option', 'refused_poll']) {
      state.rpcResults.cast_creator_poll_vote = { outcome };
      expect(await vote()).toEqual({ outcome, poll: null });
    }
    state.rpcResults.cast_creator_poll_vote = { outcome: 'success', poll: { ...publicPoll(), extra: 1 } };
    expect(await vote()).toEqual({ outcome: 'unconfirmed', poll: null });
    state.rpcResults.cast_creator_poll_vote = 'garbage';
    expect(await vote()).toEqual({ outcome: 'unconfirmed', poll: null });
  });

  it('N3: a vote result with an extra top-level key is unconfirmed', async () => {
    state.rpcResults.cast_creator_poll_vote = { outcome: 'success', poll: publicPoll(), extra: 1 };
    expect(await vote()).toEqual({ outcome: 'unconfirmed', poll: null });
  });

  it('F8 pass-through: repeat and conflict come back with the stored poll', async () => {
    for (const outcome of ['repeat', 'conflict', 'closed']) {
      state.rpcResults.cast_creator_poll_vote = { outcome, poll: publicPoll() };
      expect((await vote()).outcome).toBe(outcome);
    }
  });

  it('F3: open mode digests the browser id and passes signed_in false', async () => {
    state.rpcResults.cast_creator_poll_vote = { outcome: 'success', poll: publicPoll() };
    await vote();
    const call = state.rpcCalls.find((c) => c.name === 'cast_creator_poll_vote');
    expect(call?.args.p_signed_in).toBe(false);
    expect(call?.args.p_story_id).toBe(S_STORY);
    expect(call?.args.p_voter_digest).toMatch(/^[0-9a-f]{64}$/);
    const other = await import('./audience').then((m) =>
      m.voterDigest({ storyId: S_STORY, creatorId: S_CREATOR, browserId: S_BROWSER, userId: null, requireSignIn: false }),
    );
    expect(other.ok && call?.args.p_voter_digest === other.value).toBe(true);
  });

  it('F3: sign-in mode refuses an anonymous voter before the vote call, and digests the user id when signed in', async () => {
    state.rpcResults.read_creator_poll_snapshot = { outcome: 'ok', poll: publicPoll({ require_sign_in: true }) };
    expect(await vote()).toEqual({ outcome: 'sign_in_required', poll: null });
    expect(state.rpcCalls.some((c) => c.name === 'cast_creator_poll_vote')).toBe(false);

    state.rpcResults.cast_creator_poll_vote = { outcome: 'success', poll: publicPoll({ require_sign_in: true }) };
    await vote({ browserId: S_BROWSER, userId: S_USER });
    const call = state.rpcCalls.find((c) => c.name === 'cast_creator_poll_vote');
    expect(call?.args.p_signed_in).toBe(true);
    const expected = (await import('./audience')).voterDigest({
      storyId: S_STORY,
      creatorId: S_CREATOR,
      browserId: null,
      userId: S_USER,
      requireSignIn: true,
    });
    expect(expected.ok && call?.args.p_voter_digest === expected.value).toBe(true);
  });

  it('F4: without the creator polls access nothing reaches the database and the vote is refused', async () => {
    state.access = { allowed: false, reasons: ['flag_off'] };
    expect(await vote()).toEqual({ outcome: 'refused_poll', poll: null });
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('refuses a poll the snapshot does not show', async () => {
    state.rpcResults.read_creator_poll_snapshot = { outcome: 'ok', poll: null };
    expect(await vote()).toEqual({ outcome: 'refused_poll', poll: null });
    expect(state.rpcCalls.some((c) => c.name === 'cast_creator_poll_vote')).toBe(false);
  });

  it('reports an invalid voter identity and a missing secret without calling the database', async () => {
    expect(await vote({ browserId: 'short', userId: null })).toEqual({ outcome: 'invalid_voter', poll: null });
    delete process.env.CREATOR_SESSION_SECRET;
    expect(await vote()).toEqual({ outcome: 'unavailable', poll: null });
    expect(state.rpcCalls.some((c) => c.name === 'cast_creator_poll_vote')).toBe(false);
  });
});

describe('readPollSnapshot', () => {
  it('F4: returns "no poll" without a database call when the creator lost polls access', async () => {
    state.access = { allowed: false, reasons: ['flag_off'] };
    expect(await readPollSnapshot(S_STORY, S_CREATOR)).toEqual({ outcome: 'ok', poll: null });
    expect(state.rpcCalls).toHaveLength(0);
  });

  it('passes the snapshot through when access is fine', async () => {
    state.rpcResults.read_creator_poll_snapshot = { outcome: 'ok', poll: publicPoll() };
    expect(await readPollSnapshot(S_STORY, S_CREATOR, 'poll-1')).toEqual({ outcome: 'ok', poll: publicPoll() });
    expect(state.rpcCalls[0]?.args).toEqual({ p_story_id: S_STORY, p_creator_id: S_CREATOR, p_poll_id: 'poll-1' });
  });
});

describe('confirmPoll', () => {
  it('confirms a unique winner with its text and maps success', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll();
    const result = await confirmPoll(STORY, ACTOR, 'poll-1');
    expect(result).toEqual({ outcome: 'success', submissionId: 'sub-1' });
    expect(state.confirmCalls[0]).toEqual(['poll-1', ACTOR, 'ent-1', 'Left']);
  });

  it('lets the creator edit the winning text, within 1 to 200 characters', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll();
    await confirmPoll(STORY, ACTOR, 'poll-1', { content: '  Go left, carefully  ' });
    expect(state.confirmCalls[0]?.[3]).toBe('Go left, carefully');
    expect(await confirmPoll(STORY, ACTOR, 'poll-1', { content: '   ' })).toEqual({ outcome: 'invalid_content' });
    expect(await confirmPoll(STORY, ACTOR, 'poll-1', { content: 'x'.repeat(201) })).toEqual({ outcome: 'invalid_content' });
    expect(state.confirmCalls).toHaveLength(1);
  });

  it('refuses a different option when there is a unique winner', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll();
    expect(await confirmPoll(STORY, ACTOR, 'poll-1', { optionId: 'o2' })).toEqual({ outcome: 'invalid_choice' });
    expect(state.confirmCalls).toHaveLength(0);
  });

  it('requires an explicit choice on a tie or no votes', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll({ winning_option: null });
    expect(await confirmPoll(STORY, ACTOR, 'poll-1')).toEqual({ outcome: 'choice_required' });
    expect(await confirmPoll(STORY, ACTOR, 'poll-1', { optionId: 'nope' })).toEqual({ outcome: 'invalid_choice' });
    expect(state.confirmCalls).toHaveLength(0);
    await confirmPoll(STORY, ACTOR, 'poll-1', { optionId: 'o2' });
    expect(state.confirmCalls[0]?.[3]).toBe('Right');
  });

  it('cannot confirm a cancelled poll', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll({ status: 'cancelled' });
    expect(await confirmPoll(STORY, ACTOR, 'poll-1')).toEqual({ outcome: 'cancelled' });
    expect(state.confirmCalls).toHaveLength(0);
  });

  it('does not confirm a draft or open poll', async () => {
    for (const status of ['draft', 'open']) {
      state.rpcResults.read_creator_poll_for_creator = closedPoll({ status });
      expect(await confirmPoll(STORY, ACTOR, 'poll-1')).toEqual({ outcome: 'not_closed' });
    }
    expect(state.confirmCalls).toHaveLength(0);
  });

  it('maps an unknown poll and missing access', async () => {
    state.rpcResults.read_creator_poll_for_creator = { outcome: 'refused_poll' };
    expect(await confirmPoll(STORY, ACTOR, 'poll-1')).toEqual({ outcome: 'refused_poll' });
    state.access = { allowed: false, reasons: ['flag_off'] };
    expect(await confirmPoll(STORY, ACTOR, 'poll-1')).toEqual({ outcome: 'refused_access', reasons: ['flag_off'] });
  });

  it('passes through the wrapper outcomes', async () => {
    state.rpcResults.read_creator_poll_for_creator = closedPoll();
    for (const outcome of ['repeat', 'conflict', 'refused_state', 'refused_actor', 'refused_poll', 'invalid_content']) {
      state.confirm = outcome === 'repeat' ? { outcome, submission: { id: 'sub-1' } } : { outcome };
      const result = await confirmPoll(STORY, ACTOR, 'poll-1');
      expect(result.outcome).toBe(outcome);
    }
  });
});
