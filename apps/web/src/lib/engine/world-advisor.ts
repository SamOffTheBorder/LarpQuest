import 'server-only';

import { z } from 'zod';

import { callStructured, StructuredOutputError } from '@/lib/ai/gateway';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { withUntrustedPreamble, untrustedSections } from '@/lib/ai/untrusted';
import { createBudgetGuard } from '@/lib/ai/spend';
import { createUsageRecorder } from '@/lib/ai/usage';
import { assertMember, holdsRole, requireRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { listEntities, type Entity } from '@/lib/engine/entities';
import { stripGmNotes } from '@/lib/markdown/gm-notes';
import { listLiveChapterProse } from '@/lib/memory/live-chapter-prose';
import { getUniverseVersion } from '@/lib/engine/universes';
import { createServiceRoleClient } from '@/lib/supabase/server';
import { toJson } from '@/lib/supabase/json';
import {
  worldAdvisorPatchSchema,
  worldAdvisorResponseSchema,
  worldLedgerOperationSchema,
  type WorldAdvisorResponse,
} from '@/lib/engine/world-advisor-schema';

export { applyWorldLedgerOperations, worldAdvisorResponseSchema, worldLedgerOperationSchema } from '@/lib/engine/world-advisor-schema';

export interface WorldAdvisorRequest {
  id: string;
  storyId: string;
  requesterId: string | null;
  question: string;
  answer: string;
  grounding: WorldAdvisorResponse['grounding'];
  proposedPatch: z.infer<typeof worldLedgerOperationSchema>[];
  status: 'answered' | 'applied' | 'failed';
  failureMessage: string | null;
  appliedBy: string | null;
  beforeLedger: Record<string, unknown> | null;
  afterLedger: Record<string, unknown> | null;
  createdAt: string;
  appliedAt: string | null;
}

interface WorldAdvisorRequestRow {
  id: string;
  story_id: string;
  requester_id: string;
  question: string;
  answer: string;
  grounding: string;
  proposed_patch: unknown;
  status: string;
  failure_message: string | null;
  applied_by: string | null;
  before_ledger: unknown;
  after_ledger: unknown;
  created_at: string;
  applied_at: string | null;
}

function recordOrEmpty(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toRequest(row: WorldAdvisorRequestRow): WorldAdvisorRequest {
  const parsedPatch = worldAdvisorPatchSchema.safeParse(row.proposed_patch);
  return {
    id: row.id,
    storyId: row.story_id,
    requesterId: row.requester_id,
    question: row.question,
    answer: row.answer,
    grounding: row.grounding as WorldAdvisorResponse['grounding'],
    proposedPatch: parsedPatch.success ? parsedPatch.data : [],
    status: row.status as WorldAdvisorRequest['status'],
    failureMessage: row.failure_message,
    appliedBy: row.applied_by,
    beforeLedger: row.before_ledger === null ? null : recordOrEmpty(row.before_ledger),
    afterLedger: row.after_ledger === null ? null : recordOrEmpty(row.after_ledger),
    createdAt: row.created_at,
    appliedAt: row.applied_at,
  };
}

const REQUEST_COLUMNS =
  'id, story_id, requester_id, question, answer, grounding, proposed_patch, status, failure_message, applied_by, before_ledger, after_ledger, created_at, applied_at';

export async function listWorldAdvisorRequests(storyId: string, userId: string): Promise<WorldAdvisorRequest[]> {
  await assertMember(storyId, userId);
  // Stored answers can quote material from chapters that were hidden or rolled
  // back after the answer was written, so only owner and GM may read them.
  // Decided here from the caller's own membership, never from client input.
  if (!(await holdsRole(storyId, userId, ['owner', 'gm']))) {
    return [];
  }
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('world_advisor_requests')
    .select(REQUEST_COLUMNS)
    .eq('story_id', storyId)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error !== null) {
    throw new Error(`Failed to list World Advisor requests: ${error.message}`);
  }

  return data.map((row) => toRequest(row as unknown as WorldAdvisorRequestRow));
}

export function buildAdvisorContext(args: {
  storyTitle: string;
  worldLedger: Record<string, unknown>;
  entities: Entity[];
  chapters: { turnNumber: number; prose: string }[];
  canonText: string | null;
  validationRules: Record<string, unknown>[];
}): string {
  const recentChapters = args.chapters.slice(-5).map((chapter) => ({
    chapter: chapter.turnNumber,
    prose: stripGmNotes(chapter.prose).slice(-12_000),
  }));

  return untrustedSections([
    { heading: 'Story', untrusted: args.storyTitle },
    { heading: 'Pinned canon', untrusted: args.canonText ?? '(No compressed canon is available.)' },
    { heading: 'Validation rules', untrusted: JSON.stringify(args.validationRules, null, 2) },
    {
      heading: 'Active entities',
      untrusted: JSON.stringify(args.entities.filter((entity) => entity.status === 'active'), null, 2),
    },
    { heading: 'World ledger', untrusted: JSON.stringify(args.worldLedger, null, 2) },
    { heading: 'Recent chapters', untrusted: JSON.stringify(recentChapters, null, 2) },
  ]);
}

const WORLD_ADVISOR_SYSTEM_PROMPT = withUntrustedPreamble(
  [
    'You are StoryForge\'s World Advisor: a careful scholar and senior GM',
    'assistant for the fictional universe described in the supplied context.',
    'Answer the question using only the supplied canon, rules, entities, ledger,',
    'and recent chapters. If those sources disagree or are silent, say so and',
    'label the answer mixed or unknown rather than inventing established canon.',
    '',
    'You may propose a small world-ledger edit when the GM clearly needs to',
    'record a durable fact or open thread. Propose only top-level set/remove',
    'operations. Never propose a chapter rewrite, entity deletion, schema edit,',
    'SQL, or a change to the pinned universe version. A proposal is not applied',
    'until an owner or GM explicitly confirms it.',
    '',
    'Return JSON only, matching the required schema exactly.',
  ].join('\n'),
);

export async function askWorldAdvisor(storyId: string, userId: string, question: string): Promise<WorldAdvisorRequest> {
  // Owner and GM only: the context below includes the whole world ledger
  // (GM-private premise triggers and hook gates). Checked before any read or
  // model call so a refused caller costs no tokens.
  await requireRole(storyId, userId, ['owner', 'gm']);
  const trimmedQuestion = question.trim();
  if (trimmedQuestion.length === 0 || trimmedQuestion.length > 2_000) {
    throw new Error('Ask a question between 1 and 2,000 characters.');
  }

  const [story, entities, chapters] = await Promise.all([
    getStory(storyId, userId),
    listEntities(storyId, userId),
    listLiveChapterProse(storyId),
  ]);

  const universeVersion =
    story.universeId !== null && story.universeVersion !== null
      ? await getUniverseVersion(story.universeId, story.universeVersion)
      : null;
  const canon = universeVersion?.canonBibleSummary ?? universeVersion?.canonBibleRulesOnly;
  const context = buildAdvisorContext({
    storyTitle: story.title,
    worldLedger: story.worldLedger,
    entities,
    chapters,
    canonText: canon === null || canon === undefined ? null : JSON.stringify(canon, null, 2),
    validationRules: universeVersion?.validationRules ?? [],
  });

  const userPrompt = `${context}\n\n${untrustedSections([{ heading: 'Question', untrusted: trimmedQuestion }])}`;
  let response: WorldAdvisorResponse;
  try {
    const result = await callStructured(
      {
        apiKey: (await resolveStoryApiKey(storyId)).key,
        usage: createUsageRecorder(storyId, userId),
        budget: createBudgetGuard(storyId, userId),
      },
      {
        role: 'researcher',
        modelConfig: story.modelConfig,
        systemPrompt: WORLD_ADVISOR_SYSTEM_PROMPT,
        userPrompt,
        schema: worldAdvisorResponseSchema,
        storyId,
      },
    );
    response = result.data;
  } catch (error) {
    if (!(error instanceof StructuredOutputError)) {
      throw error;
    }

    return insertRequest(storyId, userId, {
      answer: 'The World Advisor could not produce a valid answer. No world state was changed.',
      grounding: 'unknown',
      proposedPatch: [],
      failureMessage: 'The advisor response could not be validated after a retry.',
    }, trimmedQuestion);
  }

  return insertRequest(storyId, userId, response, trimmedQuestion);
}

async function insertRequest(
  storyId: string,
  userId: string,
  response: Pick<WorldAdvisorResponse, 'answer' | 'grounding' | 'proposedPatch'> & { failureMessage?: string },
  question: string,
): Promise<WorldAdvisorRequest> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from('world_advisor_requests')
    .insert({
      story_id: storyId,
      requester_id: userId,
      question,
      answer: response.answer,
      grounding: response.grounding,
      proposed_patch: toJson(response.proposedPatch),
      status: response.failureMessage === undefined ? 'answered' : 'failed',
      failure_message: response.failureMessage ?? null,
    })
    .select(REQUEST_COLUMNS)
    .single();

  if (error !== null || data === null) {
    throw new Error(`Failed to save World Advisor response: ${error?.message ?? 'no row returned'}`);
  }

  return toRequest(data as unknown as WorldAdvisorRequestRow);
}

export async function applyWorldAdvisorEdit(
  storyId: string,
  userId: string,
  requestId: string,
): Promise<WorldAdvisorRequest> {
  await requireRole(storyId, userId, ['owner', 'gm']);
  const supabase = createServiceRoleClient();
  const { data: request, error: requestError } = await supabase
    .from('world_advisor_requests')
    .select(REQUEST_COLUMNS)
    .eq('id', requestId)
    .eq('story_id', storyId)
    .maybeSingle();

  if (requestError !== null || request === null) {
    throw new Error(`World Advisor request not found: ${requestError?.message ?? requestId}`);
  }

  const parsed = toRequest(request as unknown as WorldAdvisorRequestRow);
  if (parsed.status !== 'answered' || parsed.proposedPatch.length === 0) {
    throw new Error('This World Advisor request has no pending edit to apply.');
  }

  const { data: applied, error } = await supabase.rpc('apply_world_advisor_edit', {
    p_request_id: requestId,
    p_user_id: userId,
  });
  if (error !== null || applied === null || applied.length === 0) {
    throw new Error(`Failed to apply World Advisor edit: ${error?.message ?? 'no row returned'}`);
  }

  const result = applied[0]!;
  return {
    ...parsed,
    status: 'applied',
    appliedBy: userId,
    beforeLedger: recordOrEmpty(result.before_ledger),
    afterLedger: recordOrEmpty(result.after_ledger),
    appliedAt: result.applied_at,
  };
}
