import 'server-only';

import { after } from 'next/server';
import { z } from 'zod';

import { streamNarration } from '@/lib/ai/gateway';
import { resolveModel, type ModelConfig } from '@/lib/ai/roles';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { newFenceNonce } from '@/lib/ai/untrusted';
import {
  assembleContext,
  DEFAULT_CONTEXT_POLICY as ENGINE_DEFAULT_CONTEXT_POLICY,
  type ContextChapter,
  type ContextEntity,
  type ContextPolicy,
} from '@/lib/engine/context';
import { evaluateProposal, evaluateProposals } from '@/lib/engine/gatekeeper';
import { resolveOptionPicks } from '@/lib/engine/option-picks';
import { assertMember, requireRole } from '@/lib/engine/membership';
import { DEFAULT_PROGRESSION_MODEL } from '@/lib/engine/progression-models';
import { ruleSchema, type CanonException, type Rule } from '@/lib/engine/rules/types';
import {
  extractTurningPoint,
  isTurningPointEligible,
  readActiveMode,
  readCombatPause,
  readPacing,
  readPreviousFightStop,
  readResourceRegen,
  readTalkativeness,
  resolveTurnMode,
} from '@/lib/engine/turn-modes';
import { readChapterFormat, type ChapterFormat } from '@/lib/engine/chapter-formats';
import { liveArcs, readArcPlan } from '@/lib/engine/world-authoring';
import { runBeatCheck } from '@/lib/engine/beat-check';
import { entitySchemaSchema, type EntitySchema } from '@/lib/engine/schema';
import { acceptsSubmissions, assertTransition, type TurnStatus } from '@/lib/engine/turn-state';
import {
  buildBlockRetryAddendum,
  loadCanonExceptions,
  runValidation,
  toValidationReportJson,
} from '@/lib/engine/validator';
import type { ContextPolicy as StoredContextPolicy } from '@/lib/memory/schemas';
import { retrieveRelevantSummaries } from '@/lib/memory/retrieval';
import { onlyLiveChapters } from '@/lib/memory/live-chapters';
import { shouldSkipRetrieval } from '@/lib/memory/retrieval-policy';
import { moderateTurnSubmissions } from '@/lib/moderation/moderate';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { serverEnv } from '@/lib/env';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { loadPrivateUniverseForEngine } from './private-universe';
import { loadMergedUniverseVersion } from './universe-version-loader';
import { splitPrivateFlags } from './rule-visibility';
import { toJson } from '@/lib/supabase/json';
import { localWorkersEnabled } from '@/lib/worker/local-workers';

/**
 * The turn loop.
 *
 * open -> locked -> generating -> published, with failed as a first-class
 * retryable state. Two rules govern everything here:
 *
 *   1. Submissions persist independently of generation. No outcome deletes or
 *      alters one, so a failed turn is always retryable with the originals.
 *   2. Publication never waits on extraction. `publish_chapter` commits the
 *      chapter and only ENQUEUES extraction; the worker runs separately.
 */

export interface Turn {
  id: string;
  storyId: string;
  turnNumber: number;
  mode: string;
  sceneSetup: string | null;
  status: TurnStatus;
  partialProse: string | null;
  failureReason: string | null;
  attemptCount: number;
  /** Set when this turn is a fight-chapter-split continuation, referencing
   * the chapter it continues. Null for every ordinary turn. */
  continuesChapterId: string | null;
}

interface TurnRow {
  id: string;
  story_id: string;
  turn_number: number;
  mode: string;
  scene_setup: string | null;
  status: string;
  partial_prose: string | null;
  failure_reason: string | null;
  attempt_count: number;
  continues_chapter_id: string | null;
}

function toTurn(row: TurnRow): Turn {
  return {
    id: row.id,
    storyId: row.story_id,
    turnNumber: row.turn_number,
    mode: row.mode,
    sceneSetup: row.scene_setup,
    status: row.status as TurnStatus,
    partialProse: row.partial_prose,
    failureReason: row.failure_reason,
    attemptCount: row.attempt_count,
    continuesChapterId: row.continues_chapter_id,
  };
}

const TURN_COLUMNS =
  'id, story_id, turn_number, mode, scene_setup, status, partial_prose, failure_reason, attempt_count, continues_chapter_id';

export class TurnNotFoundError extends Error {
  constructor(readonly turnId: string) {
    super(`Turn ${turnId} not found.`);
    this.name = 'TurnNotFoundError';
  }
}

export class TurnStateError extends Error {
  constructor(
    readonly turnId: string,
    readonly status: TurnStatus,
    detail: string,
  ) {
    super(`Turn ${turnId} is ${status}: ${detail}`);
    this.name = 'TurnStateError';
  }
}

export class LiveTurnExistsError extends Error {
  constructor(readonly storyId: string) {
    super(`Story ${storyId} already has a turn that is not published.`);
    this.name = 'LiveTurnExistsError';
  }
}

export class TurnBlockedByModerationError extends Error {
  constructor(
    readonly turnId: string,
    readonly reason: string,
  ) {
    super(`Turn ${turnId} was blocked by moderation: ${reason}`);
    this.name = 'TurnBlockedByModerationError';
  }
}

export class NotEntityControllerError extends Error {
  constructor(
    readonly entityId: string,
    readonly userId: string,
  ) {
    super(`User ${userId} does not control entity ${entityId} and is not owner or GM.`);
    this.name = 'NotEntityControllerError';
  }
}

/**
 * A submission targeting an entity may only be made by that entity's
 * controller, or by owner/gm — who may submit on behalf of an unclaimed or
 * absent-player entity, per build plan 7.4.
 *
 * An unclaimed entity is GM-only rather than open to any member: control is
 * granted by the GM (see entity-claims), so letting a player act for a
 * character they were never cast in would route around that entirely.
 */
async function assertCanSubmitForEntity(
  storyId: string,
  userId: string,
  entityId: string | null,
): Promise<void> {
  if (entityId === null) {
    return;
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('entities')
    .select('controlled_by')
    .eq('id', entityId)
    .maybeSingle();

  if (error !== null) {
    throw new Error(`Failed to read entity controller: ${error.message}`);
  }

  const controlledBy = data?.controlled_by ?? null;

  if (controlledBy === userId) {
    return;
  }

  if (await hasRoleInStory(storyId, userId, ['owner', 'gm'])) {
    return;
  }

  throw new NotEntityControllerError(entityId, userId);
}

async function hasRoleInStory(storyId: string, userId: string, allowed: readonly string[]): Promise<boolean> {
  try {
    await requireRole(storyId, userId, allowed as ('owner' | 'gm' | 'player' | 'spectator')[]);
    return true;
  } catch {
    return false;
  }
}

async function loadTurn(turnId: string): Promise<Turn> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('turns')
    .select(TURN_COLUMNS)
    .eq('id', turnId)
    .maybeSingle();

  if (error !== null) {
    throw new Error(`Failed to read turn: ${error.message}`);
  }

  if (data === null) {
    throw new TurnNotFoundError(turnId);
  }

  return toTurn(data);
}

/* ------------------------------------------------------------------ *
 * 7.2  Open
 * ------------------------------------------------------------------ */

/**
 * Open a turn. The database function holds the one-live-turn invariant, so a
 * concurrent second open loses rather than creating a duplicate.
 */
export async function openTurn(
  storyId: string,
  userId: string,
  options: { mode?: string; sceneSetup?: string | null } = {},
): Promise<Turn> {
  await requireRole(storyId, userId, ['owner', 'gm']);

  const supabase = createServiceRoleClient();

  let mode = options.mode;
  if (mode === undefined) {
    const { data: story, error: storyError } = await supabase
      .from('stories')
      .select('turn_config')
      .eq('id', storyId)
      .single();

    if (storyError !== null) {
      throw new Error(`Failed to read story turn_config: ${storyError.message}`);
    }

    mode = readActiveMode(story.turn_config);
  }
  resolveTurnMode(mode); // Reject an unregistered mode before writing.

  const sceneSetup = options.sceneSetup ?? null;

  // Nullable RPC params are generated as optional rather than `| null`.
  const { data, error } = await supabase.rpc('open_turn', {
    p_story_id: storyId,
    p_mode: mode,
    ...(sceneSetup !== null ? { p_scene_setup: sceneSetup } : {}),
  });

  if (error !== null) {
    // Both the advisory-lock guard and the partial unique index surface as
    // unique violations.
    if (error.code === '23505' || error.message.includes('already has a live turn')) {
      throw new LiveTurnExistsError(storyId);
    }

    throw new Error(`Failed to open turn: ${error.message}`);
  }

  if (data === null) {
    throw new Error('Failed to open turn: no row returned.');
  }

  return toTurn(data as unknown as TurnRow);
}

/** The story's current non-published turn, if any. Read-only, for the UI. */
export async function getLiveTurn(storyId: string, userId: string): Promise<Turn | null> {
  await assertMember(storyId, userId);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('turns')
    .select(TURN_COLUMNS)
    .eq('story_id', storyId)
    .neq('status', 'published')
    .maybeSingle();

  if (error !== null) {
    throw new Error(`Failed to read live turn: ${error.message}`);
  }

  return data === null ? null : toTurn(data);
}

/**
 * Recover a generation whose worker/session disappeared. The timestamp guard
 * makes this safe to expose in the UI: an owner/GM cannot cancel a healthy
 * request before the provider timeout has elapsed.
 */
export async function recoverStaleGeneration(turnId: string, userId: string): Promise<Turn> {
  const turn = await loadTurn(turnId);
  await requireRole(turn.storyId, userId, ['owner', 'gm']);

  if (turn.status === 'locked') {
    const { data, error } = await createServiceRoleClient().rpc('recover_turn_moderation', {
      p_turn_id: turnId, p_actor_id: userId,
    });
    if (error !== null) throw new Error('Failed to recover moderation; retry this turn.');
    if (data === null) {
      throw new TurnStateError(turnId, turn.status, 'moderation is still in progress or the turn changed state.');
    }
    return toTurn(data);
  }

  if (turn.status !== 'generating' && turn.status !== 'validating') {
    throw new TurnStateError(turnId, turn.status, 'the turn is not currently generating.');
  }

  const supabase = createServiceRoleClient();
  const { data: timestampRow, error: timestampError } = await supabase
    .from('turns')
    .select('updated_at')
    .eq('id', turnId)
    .single();

  if (timestampError !== null || timestampRow === null) {
    throw new Error(`Failed to read generation timestamp: ${timestampError?.message ?? 'no row returned'}`);
  }

  const updatedAtMs = Date.parse(timestampRow.updated_at);
  const staleAfterMs = serverEnv().AI_REQUEST_TIMEOUT_MS + 30_000;
  if (!Number.isFinite(updatedAtMs) || Date.now() - updatedAtMs < staleAfterMs) {
    throw new TurnStateError(
      turnId,
      turn.status,
      `generation is still within the ${Math.ceil(staleAfterMs / 60_000)}-minute timeout window.`,
    );
  }

  const { data, error } = await supabase
    .from('turns')
    .update({
      status: 'failed',
      failure_reason: `Generation was recovered after exceeding the ${Math.ceil(staleAfterMs / 60_000)}-minute timeout.`,
    })
    .eq('id', turnId)
    .eq('status', turn.status)
    .select(TURN_COLUMNS)
    .maybeSingle();

  if (error !== null) {
    throw new Error(`Failed to recover stale generation: ${error.message}`);
  }
  if (data === null) {
    throw new TurnStateError(turnId, turn.status, 'the generation changed state concurrently.');
  }

  return toTurn(data as unknown as TurnRow);
}

export async function getTurn(turnId: string, userId: string): Promise<Turn> {
  const turn = await loadTurn(turnId);
  await assertMember(turn.storyId, userId);
  return turn;
}

/* ------------------------------------------------------------------ *
 * 7.3  Submissions
 * ------------------------------------------------------------------ */

export const submissionInputSchema = z.object({
  // A blank no-entity submission is a valid explicit GM "no story action".
  // Character actions still require content (enforced by the refinement).
  content: z.string().trim(),
  entityId: z.string().uuid().nullable().default(null),
  /** For a character action (entity attached) the Gatekeeper rules on the
   * action `content` itself — the caller sets this to the content. It may
   * also carry an explicit "request for something new" for a no-entity
   * submission. Absent for a plain GM story action. */
  proposal: z.string().trim().min(1).nullable().optional(),
  /** Owner/GM only: mark this character action as an established fact — the
   * Gatekeeper is skipped for it and the Narrator treats it as having
   * happened. Ignored (forced false) for anyone else; enforced in the write
   * path, not here. */
  takeAsFact: z.boolean().optional(),
}).superRefine((value, context) => {
  if (value.entityId !== null && value.content.length === 0) {
    context.addIssue({ code: 'custom', path: ['content'], message: 'A character action cannot be empty.' });
  }
});

export type SubmissionInput = z.infer<typeof submissionInputSchema>;

export interface Submission {
  id: string;
  turnId: string;
  /**
   * Null when the submitting account has since been deleted. The submission
   * itself is preserved regardless (CLAUDE.md #4) — this only means it can no
   * longer be attributed to a live account.
   */
  userId: string | null;
  entityId: string | null;
  content: string;
  proposal: string | null;
  takeAsFact: boolean;
}

interface SubmissionRow {
  id: string;
  turn_id: string;
  user_id: string | null;
  entity_id: string | null;
  content: string;
  proposals: unknown;
  take_as_fact?: boolean | null;
}

/** proposals is opaque jsonb, written only as {text: string} by this module. */
function toSubmission(row: SubmissionRow): Submission {
  const proposals = row.proposals as { text?: unknown } | null;
  const proposal = typeof proposals?.text === 'string' ? proposals.text : null;

  return {
    id: row.id,
    turnId: row.turn_id,
    userId: row.user_id,
    entityId: row.entity_id,
    content: row.content,
    proposal,
    takeAsFact: row.take_as_fact === true,
  };
}

/** Create a submission. Rejected unless the turn is open. */
export async function createSubmission(
  turnId: string,
  userId: string,
  input: SubmissionInput,
): Promise<Submission> {
  const parsed = submissionInputSchema.parse(input);
  const turn = await loadTurn(turnId);
  await assertMember(turn.storyId, userId);

  if (!acceptsSubmissions(turn.status) && turn.status !== 'failed') {
    throw new TurnStateError(turnId, turn.status, 'submissions are only accepted while open.');
  }

  await assertCanSubmitForEntity(turn.storyId, userId, parsed.entityId);

  const takeAsFact = await resolveTakeAsFact(turn.storyId, userId, parsed);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('submissions')
    .insert({
      turn_id: turnId,
      story_id: turn.storyId,
      user_id: userId,
      entity_id: parsed.entityId,
      content: parsed.content,
      proposals: parsed.proposal === null || parsed.proposal === undefined ? null : toJson({ text: parsed.proposal }),
      take_as_fact: takeAsFact,
    })
    .select('id, turn_id, user_id, entity_id, content, proposals, take_as_fact')
    .single();

  if (error !== null) {
    throw new Error(`Failed to create submission: ${error.message}`);
  }

  return toSubmission(data);
}

/**
 * `take_as_fact` is honored only for an entity-attached submission from a
 * user holding role `owner` or `gm`. Anyone else — or a story action with no
 * entity — gets `false`, regardless of what the request asked for.
 */
async function resolveTakeAsFact(
  storyId: string,
  userId: string,
  parsed: SubmissionInput,
): Promise<boolean> {
  if (parsed.takeAsFact !== true || parsed.entityId === null) {
    return false;
  }
  return hasRoleInStory(storyId, userId, ['owner', 'gm']);
}

/** Edit a submission. Only its author, and only while the turn is open. */
export async function updateSubmission(
  submissionId: string,
  userId: string,
  input: SubmissionInput,
): Promise<Submission> {
  const parsed = submissionInputSchema.parse(input);
  const supabase = createServiceRoleClient();

  const { data: existing, error: readError } = await supabase
    .from('submissions')
    .select('id, turn_id, user_id, story_id, source_creator_poll_id')
    .eq('id', submissionId)
    .maybeSingle();

  if (readError !== null) {
    throw new Error(`Failed to read submission: ${readError.message}`);
  }

  if (existing === null) {
    throw new Error(`Submission ${submissionId} not found.`);
  }

  if (existing.source_creator_poll_id != null) {
    throw new Error('Poll-origin actions are immutable after confirmation.');
  }

  const turn = await loadTurn(existing.turn_id);
  const canEditAny = await hasRoleInStory(turn.storyId, userId, ['owner', 'gm']);
  if (existing.user_id !== userId && !canEditAny) {
    // Same error either way: a caller who is not the author should not learn
    // whether the submission exists.
    throw new Error(`Submission ${submissionId} not found.`);
  }

  if (!acceptsSubmissions(turn.status) && turn.status !== 'failed') {
    throw new TurnStateError(turn.id, turn.status, 'submissions are frozen once locked.');
  }

  await assertCanSubmitForEntity(turn.storyId, userId, parsed.entityId);

  const takeAsFact = await resolveTakeAsFact(turn.storyId, userId, parsed);

  const { data, error } = await supabase
    .from('submissions')
    .update({
      content: parsed.content,
      entity_id: parsed.entityId,
      proposals: parsed.proposal === null || parsed.proposal === undefined ? null : toJson({ text: parsed.proposal }),
      take_as_fact: takeAsFact,
    })
    .eq('id', submissionId)
    .select('id, turn_id, user_id, entity_id, content, proposals, take_as_fact')
    .single();

  if (error !== null) {
    throw new Error(`Failed to update submission: ${error.message}`);
  }

  return toSubmission(data);
}

/** Typed outcomes from the atomic, service-only poll acceptance boundary. */
export type ConfirmCreatorPollOutcome =
  | { outcome: 'success' | 'repeat'; submission: Submission }
  | { outcome: 'conflict' | 'refused_state' | 'refused_actor' | 'refused_poll' | 'invalid_content' };

const confirmationResultSchema = z.discriminatedUnion('outcome', [
  z.object({
    outcome: z.enum(['success', 'repeat']),
    submission: z.object({
      id: z.string(), turn_id: z.string(), user_id: z.string().nullable(),
      entity_id: z.string().nullable(), content: z.string(),
      proposals: z.unknown(), take_as_fact: z.boolean(),
    }),
  }),
  z.object({ outcome: z.enum(['conflict', 'refused_state', 'refused_actor', 'refused_poll', 'invalid_content']) }),
]);

export async function confirmCreatorPoll(
  pollId: string,
  actorId: string,
  entityId: string,
  content: string,
): Promise<ConfirmCreatorPollOutcome> {
  const { data, error } = await createServiceRoleClient().rpc('confirm_creator_poll', {
    p_poll_id: pollId, p_actor_id: actorId, p_entity_id: entityId, p_content: content,
  });
  if (error !== null) throw new Error(`Failed to confirm creator poll: ${error.message}`);
  const result = confirmationResultSchema.parse(data);
  if ('submission' in result) return { outcome: result.outcome, submission: toSubmission(result.submission) };
  return result;
}

/** All submissions for a turn, in submission order. */
export async function listSubmissionsForTurn(
  turnId: string,
  userId: string,
): Promise<Submission[]> {
  const turn = await loadTurn(turnId);
  await assertMember(turn.storyId, userId);

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('submissions')
    .select('id, turn_id, user_id, entity_id, content, proposals, take_as_fact')
    .eq('turn_id', turnId)
    .order('submitted_at');

  if (error !== null) {
    throw new Error(`Failed to list submissions: ${error.message}`);
  }

  return data.map(toSubmission);
}

/* ------------------------------------------------------------------ *
 * 7.4  Lock
 * ------------------------------------------------------------------ */

/**
 * Lock a turn, freezing submissions. Rejected when there are none.
 *
 * `source: 'manual'` (the default) requires the caller to hold owner/gm — a
 * player cannot lock a turn out from under other players. `source: 'deadline'`
 * is used only by the deadline sweep (deadlines.ts), which is not acting on
 * behalf of any one user and so is exempt from the role check by design.
 */
export async function lockTurn(
  turnId: string,
  userId: string,
  options: { source?: 'manual' | 'deadline' } = {},
): Promise<Turn> {
  const source = options.source ?? 'manual';
  const turn = await loadTurn(turnId);

  if (source === 'manual') {
    await requireRole(turn.storyId, userId, ['owner', 'gm']);
  } else {
    await assertMember(turn.storyId, userId);
  }

  assertTransition(turn.status, 'locked');

  const supabase = createServiceRoleClient();
  const { count, error: countError } = await supabase
    .from('submissions')
    .select('id', { count: 'exact', head: true })
    .eq('turn_id', turnId);

  if (countError !== null) {
    throw new Error(`Failed to count submissions: ${countError.message}`);
  }

  if (count === null || count === 0) {
    throw new TurnStateError(
      turnId,
      turn.status,
      'cannot lock with no submissions — there is no player intent to address.',
    );
  }

  return completeModeration(turn, userId, true);
}

/** The claim freezes the inputs/config; only its current holder may commit. */
async function completeModeration(turn: Turn, userId: string, lock: boolean): Promise<Turn> {
  const supabase = createServiceRoleClient();
  const { data: claim, error } = await supabase.rpc('begin_turn_moderation', {
    p_turn_id: turn.id, p_actor_id: userId, p_lock: lock,
  });
  if (error !== null || claim === null) {
    throw new TurnStateError(turn.id, turn.status, 'moderation_pending; moderation is still in progress or the turn changed state.');
  }
  let completed;
  try {
    const config = claim.moderation_config as { content_rating: string; model_config: ModelConfig | null };
    const moderation = await moderateTurnSubmissions(turn.id, config.content_rating, config.model_config, turn.storyId);
    const result = await supabase.rpc('complete_turn_moderation', {
      p_turn_id: turn.id, p_actor_id: userId, p_claim: claim.moderation_claim!,
      p_verdict: moderation.verdict, p_reason: moderation.reason,
    });
    if (result.error !== null || result.data === null) {
      throw new Error('Moderation completion was not committed.');
    }
    completed = result.data;
  } catch (cause) {
    // A failed persistence attempt is pending too. Never store provider diagnostics.
    await supabase.rpc('fail_turn_moderation', {
      p_turn_id: turn.id, p_actor_id: userId, p_claim: claim.moderation_claim!,
    });
    throw new Error('Moderation could not complete; retry this turn.', { cause });
  }
  if (completed.moderation_status === 'block') {
    throw new TurnBlockedByModerationError(turn.id, completed.moderation_reason ?? 'Content blocked.');
  }
  return toTurn(completed);
}

/* ------------------------------------------------------------------ *
 * 7.6 - 7.8  Generation, failure, retry
 * ------------------------------------------------------------------ */

export interface GenerateResult {
  chapterId: string;
  prose: string;
  turnNumber: number;
  generationDurationMs: number;
}

interface StoryContextRow {
  title: string;
  world_ledger: unknown;
  model_config: unknown;
  turn_config: unknown;
  universe_id: string | null;
  universe_version: number | null;
  content_rating: string;
  conflict_policy: string;
}

/**
 * Generate, validate, and publish a chapter for a locked (or failed, on
 * retry) turn.
 *
 * A block-severity validation flag (validator-loop capability) regenerates
 * automatically within this same call, up to 2 retries, with the violation
 * appended to the next attempt's prompt — the caller sees this as a second
 * round of streamed chunks, not a new request. On any failure — generation
 * error, validator/gatekeeper call failure, or block-retry exhaustion — the
 * turn moves to `failed` with whatever prose was last streamed retained in
 * `partial_prose`. Submissions are never touched, so a retry reuses them
 * verbatim.
 */
export async function generateTurn(
  turnId: string,
  userId: string,
  onChunk?: (accumulated: string) => void,
): Promise<GenerateResult> {
  const turn = await loadTurn(turnId);
  await assertMember(turn.storyId, userId);

  // Covers both the first attempt (locked) and a retry (failed). An invalid
  // source state throws here rather than part-way through generation.
  assertTransition(turn.status, 'generating');

  const supabase = createServiceRoleClient();

  let { data: claimed, error: claimError } = await supabase.rpc('claim_moderated_generation', {
    p_turn_id: turnId, p_actor_id: userId,
  });

  if (claimError === null && claimed === null && turn.status === 'failed') {
    await completeModeration(turn, userId, false);
    ({ data: claimed, error: claimError } = await supabase.rpc('claim_moderated_generation', {
      p_turn_id: turnId, p_actor_id: userId,
    }));
  }

  if (claimError !== null) {
    throw new Error('Failed to start generation; retry this turn.');
  }

  if (claimed === null) {
    throw new TurnStateError(turnId, turn.status, 'moderation_pending or another generation is already running.');
  }

  let streamed = '';
  let attemptCount = toTurn(claimed).attemptCount;
  let promptAddendum: string | null = null;
  const generationStartedAt = Date.now();

  try {
    const context = await buildTurnContext(turn);
    const mode = resolveTurnMode(turn.mode);
    const canonExceptions = await loadCanonExceptions(turn.storyId);

    // Runs once, before the first Narrator attempt — not re-run on a
    // block-severity retry, since the proposal itself hasn't changed between
    // attempts (design.md Decision 4: the ruling must be in the Narrator's
    // hands before it writes, for either attempt).
    const gatekeeperRulings = await evaluateTurnProposals(turn.storyId, turn.id, context, canonExceptions, userId);

    // fight-chapter-split: computed once, from submission structure alone —
    // never re-evaluated per retry attempt, and enforced again below
    // regardless of what the model actually emits.
    const turningPointEligible = isTurningPointEligible(context.submissionEntityIds, turn.continuesChapterId, context.combatPause);

    let turningPoint = false;

    // Resolved once for the whole turn: the GM's OpenRouter key (else the
    // owner's, else the platform key) bills every attempt in this loop.
    const { key: openRouterKey } = await resolveStoryApiKey(turn.storyId);

    for (;;) {
      const result = await streamNarration(
        {
          apiKey: openRouterKey,
          usage: createUsageRecorder(turn.storyId, userId),
          budget: createBudgetGuard(turn.storyId, userId),
        },
        {
          modelConfig: context.modelConfig,
          systemPrompt: mode.systemPrompt({
            contentRating: context.contentRating,
            conflictPolicy: context.conflictPolicy,
            pacing: context.pacing,
            talkativeness: context.talkativeness,
            combatPause: context.combatPause,
            previousFightStop: readPreviousFightStop(context.previousChapterProse),
            resourceRegen: context.resourceRegen,
            chapterFormat: context.chapterFormat,
            participants: context.participants,
            resourceLabel: context.resourceLabel,
            gatekeeperRulings,
            turningPointEligible,
          }),
          userPrompt: promptAddendum === null ? context.prompt : `${context.prompt}\n\n${promptAddendum}`,
          onChunk: (accumulated) => {
            streamed = accumulated;
            onChunk?.(accumulated);
          },
        },
      );

      streamed = result.prose;

      if (!result.completed || result.prose.trim().length === 0) {
        throw new Error(
          result.prose.trim().length === 0
            ? result.failureReason ?? 'The narrator returned no prose.'
            : result.failureReason ??
                (result.finishReason === 'length'
                  ? 'The narrator reached its output limit before completing the chapter.'
                  : 'The narration stream ended before completing.'),
        );
      }

      // Strip the marker before it ever reaches validation, persistence, or
      // a reader — regardless of eligibility, so an ineligible turn's
      // accidental marker never leaks into a published chapter.
      const extracted = extractTurningPoint(result.prose, turningPointEligible);
      result.prose = extracted.prose;
      turningPoint = extracted.turningPoint;

      // generating -> validating: the draft is complete, but not yet publishable.
      const { error: validatingError } = await supabase
        .from('turns')
        .update({ status: 'validating' })
        .eq('id', turnId)
        .eq('status', 'generating');

      if (validatingError !== null) {
        throw new Error(`Failed to enter validation: ${validatingError.message}`);
      }

      const outcome = await runValidation({
        storyId: turn.storyId,
        chapterDraft: result.prose,
        attemptCount,
        progressionModel: context.progressionModel,
        researchRules: context.validationRules,
        canonText: context.publicCanonBibleText,
        privateCanonText: context.privateCanonBibleText,
        entities: context.entities,
        entitySchema: context.entitySchema,
        canonExceptions,
        modelConfig: context.modelConfig,
        userId,
      });

      if (outcome.action === 'publish') {
        const split = splitPrivateFlags(outcome.flags);
        const publicArgs = {
          p_turn_id: turnId,
          p_prose: result.prose,
          p_entity_ids: context.entityIds,
          p_validation_report: toValidationReportJson(split.memberFlags),
        };
        const { data: published, error: publishError } = split.privateFlags.length
          ? await supabase.rpc('publish_chapter_with_private_flags', { ...publicArgs, p_private_flags: toJson(split.privateFlags) })
          : await supabase.rpc('publish_chapter', publicArgs);

        if (publishError !== null || published === null) {
          throw new Error(publishError?.message ?? 'publish returned no row');
        }

        const chapter = published as unknown as { id: string; turn_number: number };
        const generationDurationMs = Math.max(0, Date.now() - generationStartedAt);

        // Observability must never change publication semantics: the chapter
        // has already been committed and its downstream work queued.
        const { error: durationError } = await supabase
          .from('chapters')
          .update({ generation_duration_ms: generationDurationMs })
          .eq('id', chapter.id);

        if (durationError !== null) {
          console.error('Failed to record chapter generation duration', {
            chapterId: chapter.id,
            storyId: turn.storyId,
            message: durationError.message,
          });
        }

        // fight-chapter-split: chapter 1 is already committed and published
        // above by this point — a continuation failure must never alter,
        // unpublish, or delay it, so it is caught and logged here rather
        // than propagated, same isolation pattern as
        // queueChapterIllustration's catch in image-prompts.ts.
        if (turningPoint) {
          try {
            await continueFight(chapter.id, turn.storyId);
          } catch (continuationCause) {
            console.error('fight continuation failed', {
              chapterId: chapter.id,
              storyId: turn.storyId,
              message: continuationCause instanceof Error ? continuationCause.message : String(continuationCause),
            });
          }
        }

        // Scheduled-beat check: same post-publish, never-blocking discipline.
        // The chapter is committed; whether a beat's trigger now holds is an
        // observation, not a gate. `runBeatCheck` no-ops when the story has no
        // pending beats, so this is free for stories that use none.
        try {
          await runBeatCheck(turn.storyId, chapter.id);
        } catch (beatCheckCause) {
          console.error('beat check failed', {
            chapterId: chapter.id,
            storyId: turn.storyId,
            message: beatCheckCause instanceof Error ? beatCheckCause.message : String(beatCheckCause),
          });
        }

        // Automatic chapter images: same post-publish, never-blocking discipline.
        scheduleAutoIllustration(chapter.id, turn.storyId);

        // State extraction + memory: same discipline. Publication is done; the
        // drain only moves queued rows along and a failure leaves them queued.
        scheduleExtractionKick(turn.storyId);

        return {
          chapterId: chapter.id,
          prose: result.prose,
          turnNumber: chapter.turn_number,
          generationDurationMs,
        };
      }

      if (outcome.action === 'fail') {
        throw new Error(
          `Validation blocked publication after retries: ${outcome.blockingRuleIds.join(', ')}`,
        );
      }

      // outcome.action === 'retry': validating -> generating, try again with
      // the violation appended to the prompt. Reuses the failed -> generating
      // transition shape (this is a retry within the same call, not a new
      // one), with attempt_count already incremented for the draft that just
      // got blocked.
      promptAddendum = buildBlockRetryAddendum(outcome.flags);

      const { data: retried, error: retryError } = await supabase
        .from('turns')
        .update({ status: 'generating', attempt_count: attemptCount + 1 })
        .eq('id', turnId)
        .eq('status', 'validating')
        .select(TURN_COLUMNS)
        .maybeSingle();

      if (retryError !== null || retried === null) {
        throw new Error(retryError?.message ?? 'Failed to restart generation after a block-severity flag.');
      }

      attemptCount = toTurn(retried).attemptCount;
    }
  } catch (cause) {
    await markTurnFailed(turnId, streamed, cause);
    throw cause;
  }
}

/**
 * Runs `autoIllustrateChapter` after the response: Next's `after()` inside a
 * request scope, otherwise detached with its own catch. It never throws and is
 * never awaited by publication; `autoIllustrateChapter` itself logs failures.
 */
export function scheduleAutoIllustration(chapterId: string, storyId: string): void {
  const run = async () => {
    try {
      const { autoIllustrateChapter } = await import('@/lib/engine/chapter-illustration');
      await autoIllustrateChapter(chapterId, storyId);
    } catch (cause) {
      console.error('auto chapter illustration failed to start', {
        chapterId,
        storyId,
        message: cause instanceof Error ? cause.message : String(cause),
      });
    }
  };
  try {
    after(run);
  } catch {
    // Outside a request scope (scripts, tests): start detached.
    void run();
  }
}

/**
 * Drains the extraction queue then the memory queue after the response, so
 * local play (no cron) keeps entity state and summaries current. The queues
 * are global, not per story: a claim takes the oldest queued row, which also
 * rescues rows missed earlier. Never throws and is never awaited by
 * publication; a failed run leaves its row queued for retry.
 */
export function scheduleExtractionKick(storyId: string): void {
  // Local play only: hosted deployments drain via the worker crons.
  if (!localWorkersEnabled()) return;
  const run = async () => {
    try {
      const [{ drainQueue }, { runOneExtraction }, { runOneMemoryJob }, { runExclusive }] = await Promise.all([
        import('@/lib/worker/drain'),
        import('@/lib/engine/extraction-worker'),
        import('@/lib/engine/memory-worker'),
        import('@/lib/worker/single-flight'),
      ]);
      // One drain at a time per process: extraction then memory, and never
      // alongside another kick or the cron sweep.
      await runExclusive(async () => {
        await drainQueue(() => runOneExtraction());
        await drainQueue(() => runOneMemoryJob());
      });
    } catch (cause) {
      console.error('post-publish extraction kick failed', {
        storyId,
        message: cause instanceof Error ? cause.message : String(cause),
      });
    }
  };
  try {
    after(run);
  } catch {
    void run();
  }
}

/**
 * fight-chapter-split: create and drive the automatic continuation turn that
 * resolves a fight after chapter `chapterId` published with the
 * turning-point marker.
 *
 * `continue_fight_turn` (RPC) atomically creates the new turn already
 * `locked` — same one-live-turn advisory lock as `open_turn` — with
 * submissions copied forward from the originating turn's turn_id. From
 * there this is exactly `generateTurn`'s own path: no acting user (there is
 * none), no moderation re-check (the content isn't new — see the RPC
 * comment), and `turn.continuesChapterId` being set means `generateTurn`'s
 * own eligibility check (`isTurningPointEligible`) forces this generation to
 * resolve the fight rather than split again.
 *
 * Callers must not let a failure here propagate into the original
 * `generateTurn` call's result — see the isolated catch at the call site.
 */
async function continueFight(chapterId: string, storyId: string): Promise<void> {
  const supabase = createServiceRoleClient();

  const { data: created, error } = await supabase.rpc('continue_fight_turn', {
    p_chapter_id: chapterId,
    p_story_id: storyId,
  });

  if (error !== null || created === null) {
    throw new Error(error?.message ?? 'continue_fight_turn returned no row');
  }

  const turn = toTurn(created as unknown as TurnRow);

  // Missing parent proof is recovered on an explicit retry, off publication's path.
  if (turn.status === 'failed') return;

  // No acting user drives this call, and generateTurn's own assertMember
  // check would fail without one — pass the story's owner. loadTurn/
  // assertMember only gate on membership, which the owner always has; this
  // mirrors the system-initiated nature of this whole path (design.md
  // Decision 3), not a privilege escalation, since no player-facing action
  // is being taken on anyone's behalf.
  const { data: story, error: storyError } = await supabase
    .from('stories')
    .select('owner_id')
    .eq('id', storyId)
    .single();

  if (storyError !== null || story === null || story.owner_id === null) {
    throw new Error(storyError?.message ?? `Story ${storyId} has no owner to attribute this continuation to.`);
  }

  await generateTurn(turn.id, story.owner_id);
}

/**
 * Move a turn to `failed`, retaining partial prose. Submissions are untouched
 * by design — that is what makes the turn retryable.
 */
async function markTurnFailed(
  turnId: string,
  partialProse: string,
  cause: unknown,
): Promise<void> {
  const supabase = createServiceRoleClient();
  const reason = cause instanceof Error ? cause.message : String(cause);

  const { error } = await supabase
    .from('turns')
    .update({
      status: 'failed',
      failure_reason: reason.slice(0, 2000),
      partial_prose: partialProse.length > 0 ? partialProse : null,
    })
    .eq('id', turnId);

  if (error !== null) {
    // Surfaced but not thrown: the original failure is the one worth
    // propagating to the caller.
    console.error('Failed to mark turn as failed', { turnId, message: error.message });
  }
}

/**
 * Retry a failed turn. Reuses the original submissions verbatim — nothing is
 * re-entered, and no submission is rewritten.
 */
export async function retryTurn(
  turnId: string,
  userId: string,
  onChunk?: (accumulated: string) => void,
): Promise<GenerateResult> {
  const turn = await loadTurn(turnId);

  if (turn.status !== 'failed') {
    throw new TurnStateError(turnId, turn.status, 'only a failed turn can be retried.');
  }

  return generateTurn(turnId, userId, onChunk);
}

/** Permanently remove a failed generation and its submissions. Owner/GM only. */
export async function deleteFailedTurn(turnId: string, userId: string): Promise<void> {
  const turn = await loadTurn(turnId);
  await requireRole(turn.storyId, userId, ['owner', 'gm']);
  if (turn.status !== 'failed') {
    throw new TurnStateError(turnId, turn.status, 'only a failed turn can be deleted.');
  }
  const supabase = createServiceRoleClient();
  const { error } = await supabase.rpc('delete_failed_turn', { p_turn_id: turnId, p_user_id: userId });
  if (error !== null) throw new Error(`Failed to delete failed turn: ${error.message}`);
}

/* ------------------------------------------------------------------ *
 * Context assembly inputs
 * ------------------------------------------------------------------ */

export interface ProposalSubmission {
  submissionId: string;
  entityId: string | null;
  proposal: string;
  /** Owner/GM marked this character action authoritative — skip the
   * Gatekeeper, audit it, tell the Narrator it is a given. */
  takeAsFact: boolean;
  /** Submitting user, for the audit row; null if the account is gone. */
  createdBy: string | null;
}

interface ProposalSubmissionRow {
  id: string;
  entity_id: string | null;
  user_id: string | null;
  proposals: unknown;
  take_as_fact?: boolean | null;
}

/**
 * Map raw submission rows to the proposals the Gatekeeper pass will consider.
 * A row contributes one only if it carries a `{text}` proposal (every
 * entity-attached submission does — its action content is written as the
 * proposal). `take_as_fact` is honored only for an entity-attached row whose
 * submitter is in `managerSubmitterIds` (owner/gm) — the write path already
 * enforced this; carrying it through here is defence in depth. Pure.
 */
export function buildProposalSubmissions(
  rows: readonly ProposalSubmissionRow[],
  managerSubmitterIds: ReadonlySet<string>,
): ProposalSubmission[] {
  const result: ProposalSubmission[] = [];
  for (const row of rows) {
    const proposals = row.proposals as { text?: unknown } | null;
    if (typeof proposals?.text !== 'string') {
      continue;
    }
    const takeAsFact =
      row.take_as_fact === true &&
      row.entity_id !== null &&
      row.user_id !== null &&
      managerSubmitterIds.has(row.user_id);
    result.push({
      submissionId: row.id,
      entityId: row.entity_id,
      proposal: proposals.text,
      takeAsFact,
      createdBy: row.user_id,
    });
  }
  return result;
}

interface TurnContext {
  prompt: string;
  previousChapterProse: string | null;
  canonBibleText: string | null;
  publicCanonBibleText: string | null;
  privateCanonBibleText: string | null;
  entityIds: string[];
  entities: ContextEntity[];
  modelConfig: ModelConfig | null;
  contentRating: string;
  conflictPolicy: string;
  pacing: string;
  talkativeness: number;
  combatPause: string;
  resourceRegen: string;
  chapterFormat: ChapterFormat;
  participants: { name: string }[];
  resourceLabel: string | null;
  progressionModel: string;
  entitySchema: EntitySchema | null;
  validationRules: Rule[];
  privateContext: boolean;
  proposalSubmissions: ProposalSubmission[];
  /** entity_id of every submission on this turn, for the fight-chapter-split
   * eligibility check (at most one distinct submitting entity — the fight's
   * opponent need not have submitted anything). */
  submissionEntityIds: (string | null)[];
}

/**
 * Evaluate every proposal submitted this turn through the Gatekeeper
 * (gatekeeper capability) and return the rulings as prose lines for the
 * Narrator prompt. A proposal whose Gatekeeper call fails after its own
 * retry propagates — a proposal that could not be ruled on must not reach
 * the Narrator un-adjudicated (gatekeeper spec, "Retry exhaustion raises
 * typed error and turn fails").
 */
async function evaluateTurnProposals(
  storyId: string,
  turnId: string,
  context: TurnContext,
  canonExceptions: CanonException[],
  userId: string,
): Promise<string[]> {
  if (context.proposalSubmissions.length === 0) {
    return [];
  }

  const universeRulesText = JSON.stringify({ rules: context.validationRules, canon: context.canonBibleText });
  const entityById = new Map(context.entities.map((entity) => [entity.id, entity]));
  const resolve = (submission: ProposalSubmission) => resolveOptionPicks({
    proposal: submission.proposal,
    characterName: entityById.get(submission.entityId ?? '')?.name ?? '',
    previousChapterProse: context.previousChapterProse,
  });

  if (context.modelConfig?.passes?.gatekeeper === 'batch') {
    // Capture the mode from the generation's already-loaded config. Drain all
    // bypass audits before admitting calls, then restore submission order.
    const bypasses = await Promise.allSettled(context.proposalSubmissions.map(async (submission) =>
      submission.takeAsFact && await recordTakeAsFactException(storyId, submission)));
    const eligible = context.proposalSubmissions.filter((_, index) => {
      const bypass = bypasses[index]!;
      if (bypass.status === 'rejected') throw bypass.reason;
      return !bypass.value;
    });
    const verdicts = await evaluateProposals(eligible.map((submission) => ({
      storyId, turnId, submissionId: submission.submissionId, entityId: submission.entityId,
      ...resolve(submission), progressionModel: context.progressionModel,
      universeRulesText, privateContext: context.privateContext,
      entity: submission.entityId === null ? null : entityById.get(submission.entityId) ?? null,
      canonExceptions, modelConfig: context.modelConfig,
      usage: createUsageRecorder(storyId, userId), budget: createBudgetGuard(storyId, userId),
    })));
    let rulingIndex = 0;
    return context.proposalSubmissions.map((submission, index) => {
      const entityLabel = entityById.get(submission.entityId ?? '')?.name ?? '(unclaimed entity)';
      const bypass = bypasses[index]!;
      if (bypass.status === 'fulfilled' && bypass.value) {
        return `- ${entityLabel}: "${resolve(submission).proposal}" — taken as an established fact by the GM; narrate it as having happened.`;
      }
      const { verdict } = verdicts[rulingIndex++]!;
      const limits = verdict.imposed_limits !== undefined && verdict.imposed_limits.length > 0
        ? ` Limits: ${verdict.imposed_limits.join('; ')}.` : '';
      return `- ${entityLabel} proposed: "${resolve(submission).proposal}" — verdict: ${verdict.verdict}. ${verdict.reasoning}${limits}`;
    });
  }

  // Each submission's ruling is independent — the Gatekeeper call reads only
  // this submission's proposal against shared (read-only) context, and
  // writes only its own usage_log/canon_exceptions rows. Running them
  // concurrently instead of one `await` per submission is the difference
  // between N sequential model round-trips and one round-trip's worth of
  // wall clock. Budget is checked against spend already recorded rather than
  // reserved up front (see budget.ts), so a story can overshoot its cap by at
  // most this batch's worth of calls — the same tolerance the sequential
  // loop already had for the single call that crosses the cap, just spread
  // across a few concurrent ones instead of one.
  // Drain every admitted action (including bypass audits) before the caller
  // can mark generation failed and admit a retry. Successful siblings must
  // finish saving their rulings even when another action has already failed.
  const rulings = await Promise.allSettled(
    context.proposalSubmissions.map(async (submission) => {
      const entity = submission.entityId === null ? null : (entityById.get(submission.entityId) ?? null);
      const entityLabel = entity?.name ?? '(unclaimed entity)';
      const resolved = resolve(submission);

      // Owner/GM marked this action authoritative: skip the Gatekeeper, record
      // an append-only audit row (canon-exceptions capability), and tell the
      // Narrator it is a given rather than an attempt.
      if (submission.takeAsFact && await recordTakeAsFactException(storyId, submission)) {
        return `- ${entityLabel}: "${resolved.proposal}" — taken as an established fact by the GM; narrate it as having happened.`;
      }

      const { verdict } = await evaluateProposal({
        storyId,
        turnId,
        submissionId: submission.submissionId,
        entityId: submission.entityId,
        proposal: resolved.proposal,
        previousOptions: resolved.previousOptions,
        progressionModel: context.progressionModel,
        universeRulesText,
        privateContext: context.privateContext,
        entity,
        canonExceptions,
        modelConfig: context.modelConfig,
        usage: createUsageRecorder(storyId, userId),
        budget: createBudgetGuard(storyId, userId),
      });

      const limits = verdict.imposed_limits !== undefined && verdict.imposed_limits.length > 0
        ? ` Limits: ${verdict.imposed_limits.join('; ')}.`
        : '';

      return `- ${entityLabel} proposed: "${resolved.proposal}" — verdict: ${verdict.verdict}. ${verdict.reasoning}${limits}`;
    }),
  );

  return rulings.map((ruling) => {
    // Settlements retain submission order, independently of completion order.
    if (ruling.status === 'rejected') throw ruling.reason;
    return ruling.value;
  });
}

/**
 * Write the append-only audit row for a `take_as_fact` bypass — one per
 * submission, idempotent across turn retries via the unique index on
 * `canon_exceptions.submission_id`. No `proposals` row is written for a
 * bypassed action; this is its only ruling record.
 */
async function recordTakeAsFactException(
  storyId: string,
  submission: ProposalSubmission,
): Promise<boolean> {
  if (submission.createdBy === null) return false;
  const supabase = createServiceRoleClient();
  const { error } = await supabase.from('canon_exceptions').insert({
    story_id: storyId,
    rule_id: 'take_as_fact',
    entity_id: submission.entityId,
    exception_note: submission.proposal,
    created_by: submission.createdBy,
    submission_id: submission.submissionId,
  });

  // Attribution may disappear after context loading; a failed FK audit makes
  // the action stricter (Gatekeeper), never an unaudited authoritative fact.
  if (error?.code === '23503') return false;
  // An already recorded bypass remains idempotent on retry.
  if (error !== null && error.code !== '23505') {
    throw new Error(`Failed to record take-as-fact exception: ${error.message}`);
  }
  return true;
}

/**
 * Gather the persisted inputs and run the pure `assembleContext`. All reads,
 * no writes — assembly itself stays pure.
 */
async function buildTurnContext(turn: Turn): Promise<TurnContext> {
  const supabase = createServiceRoleClient();

  const [storyResult, entityResult, chapterResult, submissionResult] = await Promise.all([
    supabase
      .from('stories')
      .select(
        'title, world_ledger, model_config, turn_config, universe_id, universe_version, content_rating, conflict_policy',
      )
      .eq('id', turn.storyId)
      .single(),
    supabase
      .from('entities')
      .select('id, type, name, status, data')
      .eq('story_id', turn.storyId),
    onlyLiveChapters(
      supabase.from('chapters').select('turn_number, prose').eq('story_id', turn.storyId),
    )
      .order('turn_number', { ascending: false })
      .limit(5),
    supabase
      .from('submissions')
      .select('id, content, entity_id, user_id, proposals, take_as_fact')
      .eq('turn_id', turn.id)
      .order('submitted_at'),
  ]);

  if (storyResult.error !== null) {
    throw new Error(`Failed to read story: ${storyResult.error.message}`);
  }

  if (entityResult.error !== null) {
    throw new Error(`Failed to read entities: ${entityResult.error.message}`);
  }

  if (chapterResult.error !== null) {
    throw new Error(`Failed to read chapters: ${chapterResult.error.message}`);
  }

  if (submissionResult.error !== null) {
    throw new Error(`Failed to read submissions: ${submissionResult.error.message}`);
  }

  const story = storyResult.data as StoryContextRow;

  const entities: ContextEntity[] = entityResult.data.map((row) => ({
    id: row.id,
    type: row.type,
    name: row.name,
    status: row.status,
    data: (row.data ?? {}) as Record<string, unknown>,
  }));

  const entityNames = new Map(entities.map((entity) => [entity.id, entity.name]));

  // Query returned newest-first for the limit; assembly wants oldest-first.
  const recentChapters: ContextChapter[] = chapterResult.data
    .map((row) => ({ turnNumber: row.turn_number, prose: row.prose }))
    .reverse();

  const submissions = submissionResult.data.map((row) => ({
    entityName: row.entity_id === null ? null : (entityNames.get(row.entity_id) ?? null),
    content: row.content,
  }));

  const participants = resolveTurnParticipants(
    submissionResult.data.map((row) => row.entity_id),
    entities,
  );

  // Resolve, once, which distinct submitters hold owner/gm — used to decide
  // whether a `take_as_fact` flag on their submission is honored.
  const submitterIds = [
    ...new Set(
      submissionResult.data
        .map((row) => row.user_id)
        .filter((id): id is string => id !== null),
    ),
  ];
  const managerSubmitters = new Set(
    (
      await Promise.all(
        submitterIds.map(async (id) => ({
          id,
          isManager: await hasRoleInStory(turn.storyId, id, ['owner', 'gm']),
        })),
      )
    )
      .filter((r) => r.isManager)
      .map((r) => r.id),
  );

  const proposalSubmissions = buildProposalSubmissions(submissionResult.data, managerSubmitters);

  const toneDirectives = readToneDirectives(story.turn_config);
  const modelConfig = (story.model_config ?? null) as ModelConfig | null;

  // Narration context: every live arc regardless of visibility, plus any beat
  // the post-publish beat check has ARMED (its trigger judged to hold). A
  // gm_private arc still drives the narrator; only player-facing surfaces
  // strip it. Armed beats are never pre-announced — the renderer says so.
  const arcDirections = liveArcs(readArcPlan(story.turn_config)).map((arc) => ({
    name: arc.name,
    summary: arc.summary,
    characters: arc.characters,
    kind: arc.kind,
    chaptersAway: arc.chaptersAway,
    track: arc.track ?? 'main',
    armedBeats: (arc.beats ?? [])
      .filter((beat) => beat.status === 'armed')
      .map((beat) => ({ summary: beat.summary, trigger: beat.trigger })),
  }));

  const { contextPolicy, canonBibleText, publicCanonBibleText, privateCanonBibleText, entitySchema, progressionModel, validationRules, privateContext } = await resolveUniverseContext(
    turn.storyId,
    story.universe_id,
    story.universe_version,
  );

  const queryText = submissions.map((submission) => submission.content).join('\n');
  let retrievedSummaries: Awaited<ReturnType<typeof retrieveRelevantSummaries>> = [];
  if (queryText.length > 0 && (contextPolicy.retrievedChapters ?? 0) > 0) {
    const model = resolveModel('embedder', modelConfig).model;
    const { key } = await resolveStoryApiKey(turn.storyId);
    if (shouldSkipRetrieval(model, Boolean(key))) {
      console.warn('Memory search of older chapters was skipped: no embedding provider is configured for this story.', { storyId: turn.storyId, turnId: turn.id });
    } else {
      retrievedSummaries = await retrieveRelevantSummaries({
        storyId: turn.storyId,
        queryText,
        k: contextPolicy.retrievedChapters ?? 0,
        modelConfig,
        usage: createUsageRecorder(turn.storyId, null),
        budget: createBudgetGuard(turn.storyId, null),
      });
    }
  }

  const assembled = assembleContext({
    story: {
      title: story.title,
      toneDirectives,
      worldLedger: (story.world_ledger ?? {}) as Record<string, unknown>,
      canonBibleText,
    },
    turn: {
      turnNumber: turn.turnNumber,
      mode: turn.mode,
      sceneSetup: turn.sceneSetup,
    },
    entities,
    recentChapters,
    retrievedSummaries,
    submissions,
    arcDirections,
    policy: contextPolicy,
    // Fresh per assembly, so the fences around this turn's player content
    // cannot be predicted by whoever wrote that content.
    fenceNonce: newFenceNonce(),
  });

  return {
    prompt: assembled.prompt,
    previousChapterProse: chapterResult.data[0]?.prose ?? null,
    canonBibleText,
    publicCanonBibleText,
    privateCanonBibleText,
    privateContext,
    entityIds: entities.filter((entity) => entity.status === 'active').map((entity) => entity.id),
    entities,
    modelConfig,
    contentRating: story.content_rating,
    conflictPolicy: story.conflict_policy,
    pacing: readPacing(story.turn_config),
    talkativeness: readTalkativeness(story.turn_config),
    combatPause: readCombatPause(story.turn_config),
    resourceRegen: readResourceRegen(story.turn_config),
    chapterFormat: readChapterFormat(story.turn_config),
    participants,
    resourceLabel: resolveResourceLabel(entitySchema),
    progressionModel,
    entitySchema,
    validationRules,
    proposalSubmissions,
    submissionEntityIds: submissionResult.data.map((row) => row.entity_id),
  };
}

/** turn_config is opaque jsonb; read one optional key without asserting a shape. */
function readToneDirectives(turnConfig: unknown): string | null {
  if (turnConfig === null || typeof turnConfig !== 'object') {
    return null;
  }

  const value = (turnConfig as Record<string, unknown>).tone_directives;

  return typeof value === 'string' && value.length > 0 ? value : null;
}

interface UniverseContext {
  contextPolicy: ContextPolicy;
  canonBibleText: string | null;
  publicCanonBibleText: string | null;
  privateCanonBibleText: string | null;
  entitySchema: EntitySchema | null;
  progressionModel: string;
  validationRules: Rule[];
  privateContext: boolean;
}

/**
 * Resolve the story's pinned universe version's context policy, compressed
 * canon bible text, progression model, and validation rules. An unpinned
 * story (no universe, or one created before Phase 2) gets the documented
 * default policy, no canon bible, the `none` progression model, and no
 * research-derived rules (the Standard Rule Pack still applies — see
 * rule-engine.ts) — exactly Phase 1 behavior, per context-assembly spec's
 * "Story without a pinned universe version uses default policy."
 */
async function resolveUniverseContext(
  storyId: string,
  universeId: string | null | undefined,
  universeVersion: number | null | undefined,
): Promise<UniverseContext> {
  if (universeId === null || universeId === undefined || universeVersion === null || universeVersion === undefined) {
    return {
      contextPolicy: ENGINE_DEFAULT_CONTEXT_POLICY,
      canonBibleText: null,
      publicCanonBibleText: null,
      privateCanonBibleText: null,
      entitySchema: null,
      progressionModel: DEFAULT_PROGRESSION_MODEL,
      validationRules: [],
      privateContext: false,
    };
  }

  // The shared loader merges the base character fields into the schema.
  const data = await loadMergedUniverseVersion(createServiceRoleClient(), universeId, universeVersion);

  if (data === null) {
    return {
      contextPolicy: ENGINE_DEFAULT_CONTEXT_POLICY,
      canonBibleText: null,
      publicCanonBibleText: null,
      privateCanonBibleText: null,
      entitySchema: null,
      progressionModel: DEFAULT_PROGRESSION_MODEL,
      validationRules: [],
      privateContext: false,
    };
  }

  const stored = data.contextPolicy as StoredContextPolicy | null;
  const contextPolicy: ContextPolicy = {
    recentChapters: stored?.recent_chapters ?? ENGINE_DEFAULT_CONTEXT_POLICY.recentChapters,
    tokenBudget: stored?.token_budget ?? ENGINE_DEFAULT_CONTEXT_POLICY.tokenBudget,
    retrievedChapters: stored?.retrieved_chapters ?? 5,
    retrievalBias: stored?.retrieval_bias ?? 'precedent',
    canonCompression: stored?.canon_compression ?? 'full',
  };

  const privateContent = await loadPrivateUniverseForEngine(universeId, universeVersion, { storyId });
  const publicCanonBibleText = resolveCanonBibleText(
    contextPolicy.canonCompression,
    data.canonBibleSummary,
    data.canonBibleRulesOnly,
  );

  const privateCanon = privateContent === null ? null
    : contextPolicy.canonCompression === 'summary' ? privateContent.canon_bible_summary ?? privateContent.canon_documents
    : contextPolicy.canonCompression === 'rules_only' ? privateContent.canon_bible_rules_only ?? privateContent.canon_documents
    : privateContent.canon_documents;
  const privateCanonBibleText = privateCanon && Object.keys(privateCanon).length ? JSON.stringify(privateCanon) : null;
  const canonBibleText = [publicCanonBibleText, privateCanonBibleText].filter(Boolean).join('\n\n') || null;
  const validationRules = [...parseValidationRules(data.validationRules), ...(privateContent?.validation_rules ?? [])];
  const parsedEntitySchema = entitySchemaSchema.safeParse(data.entitySchema);
  const entitySchema = parsedEntitySchema.success ? parsedEntitySchema.data : null;

  return { contextPolicy, canonBibleText, publicCanonBibleText, privateCanonBibleText, entitySchema, progressionModel: data.progressionModel, validationRules, privateContext: !!(privateContent?.validation_rules.length || privateCanonBibleText) };
}

/** Preserve first-submission order, omit unassigned/unknown ids, and include
 * each participating character only once. Pure and independent of genre. */
export function resolveTurnParticipants(
  submissionEntityIds: readonly (string | null)[],
  entities: readonly ContextEntity[],
): { name: string }[] {
  const entitiesById = new Map(entities.map((entity) => [entity.id, entity]));
  const seen = new Set<string>();
  const participants: { name: string }[] = [];

  for (const entityId of submissionEntityIds) {
    if (entityId === null || seen.has(entityId)) continue;
    const entity = entitiesById.get(entityId);
    if (entity === undefined || entity.type !== 'character') continue;
    seen.add(entityId);
    participants.push({ name: entity.name });
  }

  return participants;
}

/** The STATUS resource column is driven by schema data: the first resource
 * field on the generic `character` entity type. A malformed/missing schema
 * degrades to no resource column. */
export function resolveResourceLabel(entitySchema: EntitySchema | null): string | null {
  const resource = entitySchema?.entity_types.character?.fields.find(
    (field) => field.type === 'resource',
  );
  return resource?.label ?? resource?.key ?? null;
}

/** universe_versions.validation_rules is opaque jsonb, written only through
 * universes.ts's universeVersionInputSchema — parse defensively rather than
 * casting, so a malformed row degrades to "no research rules" instead of
 * throwing mid-generation. */
function parseValidationRules(value: unknown): Rule[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const parsed = z.array(ruleSchema).safeParse(value);
  return parsed.success ? parsed.data : [];
}

/** No `full` variant is stored separately — `canon_compression: 'full'` means
 * "no compression," which this module has no full canon bible to render from
 * yet (see universes.ts's UniverseVersionInput.canonBible doc comment), so it
 * resolves to null exactly like an unpinned story. */
function resolveCanonBibleText(
  canonCompression: string | undefined,
  summary: unknown,
  rulesOnly: unknown,
): string | null {
  if (canonCompression === 'summary' && summary !== null && summary !== undefined) {
    return JSON.stringify(summary, null, 2);
  }

  if (canonCompression === 'rules_only' && rulesOnly !== null && rulesOnly !== undefined) {
    return JSON.stringify(rulesOnly, null, 2);
  }

  return null;
}
