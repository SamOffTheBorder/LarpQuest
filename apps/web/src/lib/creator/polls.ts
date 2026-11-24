import 'server-only';

import { randomBytes } from 'node:crypto';

import { z } from 'zod';

import { confirmCreatorPoll } from '@/lib/engine/turns';
import { assertWithinRateLimit } from '@/lib/rate-limit';
import { toJson } from '@/lib/supabase/json';
import { createServiceRoleClient } from '@/lib/supabase/server';

import { voterDigest } from './audience';
import { buildPublicPoll, type PublicPoll } from './public-view';
import { getCreatorPlugin, VIEWER_POLLS_PLUGIN, type CreatorPluginDefinition } from './registry';
import { getCreatorAccess, getCreatorSettings, type CreatorAccessReason } from './settings';

/**
 * Creator poll service. Every function that acts for a creator takes the actor
 * id as a parameter: it MUST be the verified signed-in user's id, supplied by
 * the caller, never read from request data. No model call happens here.
 *
 * The plugin that governs polls is named by a constant from the registry, so no
 * plugin slug literal is written outside it. Every function that acts on a poll
 * takes the story id and the database refuses a poll that is not in that story.
 */

export const TEXT_MIN = 1;
export const TEXT_MAX = 200;
export const OPTIONS_MIN = 2;
export const OPTIONS_MAX = 5;
export const DURATION_MIN_SECONDS = 15;
export const DURATION_MAX_SECONDS = 1800;

export class PollValidationError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid poll: ${issues.join('; ')}`);
    this.name = 'PollValidationError';
  }
}

export interface PollOption {
  id: string;
  text: string;
}

export interface ValidPoll {
  title: string;
  options: PollOption[];
}

function checkText(label: string, raw: unknown, issues: string[]): string {
  if (typeof raw !== 'string') {
    issues.push(`${label} must be text`);
    return '';
  }
  const text = raw.trim();
  if (text.length < TEXT_MIN || text.length > TEXT_MAX) {
    issues.push(`${label} must be ${TEXT_MIN} to ${TEXT_MAX} characters`);
  }
  return text;
}

function newOptionId(): string {
  return `o_${randomBytes(6).toString('base64url')}`;
}

/** Trim, bound and de-duplicate; gives each option an opaque id. Throws PollValidationError. */
export function validatePollContent(title: unknown, options: unknown): ValidPoll {
  const issues: string[] = [];
  const cleanTitle = checkText('title', title, issues);
  const cleanOptions: PollOption[] = [];
  if (!Array.isArray(options)) {
    issues.push('options must be a list');
  } else {
    if (options.length < OPTIONS_MIN || options.length > OPTIONS_MAX) {
      issues.push(`there must be ${OPTIONS_MIN} to ${OPTIONS_MAX} options`);
    }
    const seen = new Set<string>();
    options.forEach((raw, index) => {
      const text = checkText(`option ${index + 1}`, raw, issues);
      if (text === '') return;
      const key = text.toLowerCase();
      if (seen.has(key)) issues.push(`option ${index + 1} repeats an earlier option`);
      seen.add(key);
      cleanOptions.push({ id: newOptionId(), text });
    });
  }
  if (issues.length > 0) throw new PollValidationError(issues);
  return { title: cleanTitle, options: cleanOptions };
}

export function validateDuration(seconds: unknown): number {
  if (
    typeof seconds !== 'number' ||
    !Number.isInteger(seconds) ||
    seconds < DURATION_MIN_SECONDS ||
    seconds > DURATION_MAX_SECONDS
  ) {
    throw new PollValidationError([`duration must be a whole number of seconds from ${DURATION_MIN_SECONDS} to ${DURATION_MAX_SECONDS}`]);
  }
  return seconds;
}

function pollsPlugin(): CreatorPluginDefinition {
  const plugin = getCreatorPlugin(VIEWER_POLLS_PLUGIN);
  if (plugin === undefined) throw new Error('No creator plugin defines poll settings');
  return plugin;
}

const pollSchema = z
  .object({
    id: z.string(),
    status: z.enum(['draft', 'open', 'closed', 'cancelled']),
    title: z.string(),
    options: z.array(z.object({ id: z.string(), text: z.string() })),
    tallies: z.array(z.object({ optionId: z.string(), count: z.number() })),
    require_sign_in: z.boolean(),
    closes_at: z.string().nullable(),
    server_time: z.string(),
    creator_id: z.string(),
    story_id: z.string(),
    // Both are set null by the database when the turn or entity is deleted.
    turn_id: z.string().nullable(),
    entity_id: z.string().nullable(),
    winning_option: z.string().nullable(),
    submission_id: z.string().nullable(),
  })
  .passthrough();

/** The creator's own view of a poll (ids and winner included). */
export type CreatorPoll = z.infer<typeof pollSchema>;

const rpcResultSchema = z.object({ outcome: z.string(), poll: pollSchema.nullable().optional() }).passthrough();

interface RpcResult {
  outcome: string;
  poll: CreatorPoll | null;
}

/** The public poll exactly as the SQL functions return it: eight keys, nothing else. */
const dbPublicPollSchema = z
  .object({
    id: z.string(),
    status: z.enum(['draft', 'open', 'closed', 'cancelled']),
    title: z.string(),
    options: z.array(z.object({ id: z.string(), text: z.string() }).strict()),
    tallies: z.array(z.object({ optionId: z.string(), count: z.number() }).strict()),
    require_sign_in: z.boolean(),
    closes_at: z.string().nullable(),
    server_time: z.string(),
  })
  .strict();

/** What cast_creator_poll_vote returns: an outcome, plus the public poll when it has one. */
const castResultSchema = z.object({ outcome: z.string(), poll: dbPublicPollSchema.nullable().optional() }).strict();

async function rawRpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  // The function names are typed in database.types.ts; the arguments are checked there at the call sites below.
  const client = createServiceRoleClient() as unknown as {
    rpc(fn: string, params: Record<string, unknown>): Promise<{ data: unknown; error: { message: string } | null }>;
  };
  const { data, error } = await client.rpc(name, args);
  if (error !== null) throw new Error(`Failed to call ${name}: ${error.message}`);
  return data;
}

async function callRpc(name: string, args: Record<string, unknown>): Promise<RpcResult> {
  const data = await rawRpc(name, args);
  const parsed = rpcResultSchema.parse(data);
  return { outcome: parsed.outcome, poll: parsed.poll ?? null };
}

export type RefusedAccess = { outcome: 'refused_access'; reasons: CreatorAccessReason[] };

async function checkAccess(storyId: string, actorId: string): Promise<RefusedAccess | null> {
  const access = await getCreatorAccess(storyId, actorId, pollsPlugin().slug);
  return access.allowed ? null : { outcome: 'refused_access', reasons: access.reasons };
}

export type PollResult = { outcome: string; poll: CreatorPoll | null };

export type DraftOutcome = PollResult | RefusedAccess;

/** Create a draft poll on the actor's character's next action. */
export async function createPollDraft(
  storyId: string,
  actorId: string,
  input: { turnId: string; entityId: string; title: unknown; options: unknown },
): Promise<DraftOutcome> {
  const valid = validatePollContent(input.title, input.options);
  const refused = await checkAccess(storyId, actorId);
  if (refused !== null) return refused;
  return callRpc('create_creator_poll_draft', {
    p_story_id: storyId,
    p_creator_id: actorId,
    p_turn_id: input.turnId,
    p_entity_id: input.entityId,
    p_title: valid.title,
    p_options: toJson(valid.options),
  });
}

/**
 * Open a draft. Duration and sign-in mode default from the member's settings
 * and are frozen in the database at this moment. Applies creator_poll_start.
 */
export async function startPoll(
  storyId: string,
  actorId: string,
  pollId: string,
  overrides: { durationSeconds?: number; requireSignIn?: boolean } = {},
): Promise<DraftOutcome> {
  if (overrides.durationSeconds !== undefined) validateDuration(overrides.durationSeconds);
  const refused = await checkAccess(storyId, actorId);
  if (refused !== null) return refused;

  const plugin = pollsPlugin();
  const stored = (await getCreatorSettings(storyId, actorId))?.settings.plugins[plugin.slug];
  const storedDuration = stored?.defaultDurationSeconds;
  const storedSignIn = stored?.requireSignIn;
  const duration = validateDuration(
    overrides.durationSeconds ?? (typeof storedDuration === 'number' ? storedDuration : plugin.defaults.defaultDurationSeconds),
  );
  const requireSignIn =
    overrides.requireSignIn ?? (typeof storedSignIn === 'boolean' ? storedSignIn : plugin.defaults.requireSignIn === true);

  await assertWithinRateLimit('creator_poll_start', `${actorId}:${storyId}`);
  return callRpc('open_creator_poll', {
    p_poll_id: pollId,
    p_story_id: storyId,
    p_actor_id: actorId,
    p_duration_seconds: duration,
    p_require_sign_in: requireSignIn,
  });
}

/** Close an open poll early. */
export async function closePoll(storyId: string, actorId: string, pollId: string): Promise<DraftOutcome> {
  const refused = await checkAccess(storyId, actorId);
  if (refused !== null) return refused;
  return callRpc('close_creator_poll', { p_poll_id: pollId, p_story_id: storyId, p_actor_id: actorId });
}

/** Cancel needs only that the actor owns the poll, so a creator who lost access can still withdraw it. */
export async function cancelPoll(storyId: string, actorId: string, pollId: string): Promise<PollResult> {
  return callRpc('cancel_creator_poll', { p_poll_id: pollId, p_story_id: storyId, p_actor_id: actorId });
}

/** The creator's own settled view of one poll. */
export async function readPollForCreator(storyId: string, actorId: string, pollId: string): Promise<PollResult> {
  return callRpc('read_creator_poll_for_creator', { p_poll_id: pollId, p_story_id: storyId, p_actor_id: actorId });
}

/** Who is voting: the browser cookie identity and the verified user id; either may be null. */
export interface VoterInput {
  browserId: string | null;
  /** Verified signed-in user id, never read from request data. */
  userId: string | null;
}

export type CastOutcome = {
  outcome: string;
  /** The four-key public view, when the database returned a poll. */
  poll: PublicPoll | null;
};

/**
 * Cast a vote. The creator's polls access is checked first; a failure is
 * answered like a missing poll. The poll's mode comes from a service-side read,
 * the digest from the user id (sign-in mode) or the browser id, and the SQL
 * function enforces sign-in and first-vote-counts. Once the vote call has been
 * made this never throws on the result: one that cannot be parsed is reported
 * as 'unconfirmed' because the vote may already be stored.
 */
export async function castVote(
  pollId: string,
  storyId: string,
  creatorId: string,
  voter: VoterInput,
  optionId: string,
): Promise<CastOutcome> {
  const refused = await checkAccess(storyId, creatorId);
  if (refused !== null) return { outcome: 'refused_poll', poll: null };

  const mode = await readPollMode(storyId, creatorId, pollId);
  if (mode === null) return { outcome: 'refused_poll', poll: null };

  const digest = voterDigest({
    storyId,
    creatorId,
    browserId: voter.browserId,
    userId: voter.userId,
    requireSignIn: mode.requireSignIn,
  });
  if (!digest.ok) {
    return { outcome: digest.reason === 'invalid' ? 'invalid_voter' : digest.reason, poll: null };
  }

  const data = await rawRpc('cast_creator_poll_vote', {
    p_poll_id: pollId,
    p_story_id: storyId,
    p_creator_id: creatorId,
    p_voter_digest: digest.value,
    p_option_id: optionId,
    p_signed_in: voter.userId !== null && voter.userId !== '',
  });
  const parsed = castResultSchema.safeParse(data);
  if (!parsed.success) return { outcome: 'unconfirmed', poll: null };
  const poll = parsed.data.poll ?? null;
  return { outcome: parsed.data.outcome, poll: poll === null ? null : buildPublicPoll({ outcome: 'ok', poll }) };
}

async function readPollMode(
  storyId: string,
  creatorId: string,
  pollId: string,
): Promise<{ requireSignIn: boolean } | null> {
  const data = await rawRpc('read_creator_poll_snapshot', {
    p_story_id: storyId,
    p_creator_id: creatorId,
    p_poll_id: pollId,
  });
  const parsed = z
    .object({ outcome: z.string(), poll: dbPublicPollSchema.nullable().optional() })
    .passthrough()
    .safeParse(data);
  if (!parsed.success || parsed.data.outcome !== 'ok' || !parsed.data.poll) return null;
  return { requireSignIn: parsed.data.poll.require_sign_in };
}

/**
 * The raw public snapshot result for build via public-view.ts. Without a poll
 * id it is the creator's latest open poll, else their latest closed one. When
 * the creator no longer has polls access the answer is "no poll": the poll is
 * hidden, not cancelled, and reappears if access returns.
 */
export async function readPollSnapshot(storyId: string, creatorId: string, pollId?: string): Promise<unknown> {
  const refused = await checkAccess(storyId, creatorId);
  if (refused !== null) return { outcome: 'ok', poll: null };
  return rawRpc('read_creator_poll_snapshot', {
    p_story_id: storyId,
    p_creator_id: creatorId,
    p_poll_id: pollId ?? null,
  });
}

export type ConfirmPollOutcome =
  | RefusedAccess
  | {
      outcome:
        | 'success'
        | 'repeat'
        | 'conflict'
        | 'refused_state'
        | 'refused_actor'
        | 'refused_poll'
        | 'invalid_content'
        | 'cancelled'
        | 'not_closed'
        | 'choice_required'
        | 'invalid_choice';
      submissionId?: string;
    };

/**
 * Confirm a closed poll as the creator's action. A unique winner is used as is;
 * a tie or no votes needs an explicit optionId. The text may be edited
 * (same 1 to 200 character rule). A cancelled poll cannot be confirmed.
 */
export async function confirmPoll(
  storyId: string,
  actorId: string,
  pollId: string,
  choice: { optionId?: string; content?: string } = {},
): Promise<ConfirmPollOutcome> {
  const refused = await checkAccess(storyId, actorId);
  if (refused !== null) return refused;

  const read = await callRpc('read_creator_poll_for_creator', {
    p_poll_id: pollId,
    p_story_id: storyId,
    p_actor_id: actorId,
  });
  if (read.outcome !== 'ok' || read.poll === null) return { outcome: 'refused_poll' };
  const poll = read.poll;
  if (poll.status === 'cancelled') return { outcome: 'cancelled' };
  if (poll.status !== 'closed') return { outcome: 'not_closed' };

  let option: PollOption | undefined;
  if (poll.winning_option !== null) {
    if (choice.optionId !== undefined && choice.optionId !== poll.winning_option) return { outcome: 'invalid_choice' };
    option = poll.options.find((candidate) => candidate.id === poll.winning_option);
  } else {
    if (choice.optionId === undefined) return { outcome: 'choice_required' };
    option = poll.options.find((candidate) => candidate.id === choice.optionId);
  }
  if (option === undefined) return { outcome: 'invalid_choice' };

  let content = option.text;
  if (choice.content !== undefined) {
    const issues: string[] = [];
    content = checkText('content', choice.content, issues);
    if (issues.length > 0) return { outcome: 'invalid_content' };
  }

  // The entity was deleted after the poll closed: there is no one to act for.
  if (poll.entity_id === null) return { outcome: 'refused_poll' };
  const result = await confirmCreatorPoll(pollId, actorId, poll.entity_id, content);
  if ('submission' in result) return { outcome: result.outcome, submissionId: result.submission.id };
  return { outcome: result.outcome };
}
