import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { NextRequest } from 'next/server';

/**
 * Turn loop behavior against a fake database.
 *
 * The invariant under test is the one the whole design rests on: no generation
 * outcome may delete or alter a submission. The fake records every write, so a
 * test can assert that a failure path touched `turns` and nothing else.
 */

const state = vi.hoisted(() => ({
  turns: new Map<string, Record<string, unknown>>(),
  chapters: new Map<string, Record<string, unknown>>(),
  submissions: [] as Record<string, unknown>[],
  entities: new Map<string, Record<string, unknown>>(),
  /** key: `${storyId}:${userId}` -> role */
  members: new Map<string, string>(),
  /** Every table mutated, in order. Submissions must never appear. */
  writes: [] as { table: string; op: string; values?: Record<string, unknown> }[],
  narrationBehavior: 'succeed' as 'succeed' | 'throw' | 'incomplete' | 'turningPoint' | 'turningPointThenResolve',
  storyTurnConfig: {} as Record<string, unknown>,
  storyOwnerId: 'user-1',
  nextChapterNumber: 1,
  continueFightBehavior: 'succeed' as 'succeed' | 'notFound',
  durationWriteFails: false,
  beatCheckBehavior: 'succeed' as 'succeed' | 'throw',
  beatCheckCalls: 0,
  pinned: false,
  privateReadError: false,
  modelPrompts: [] as { role: string; userPrompt?: string | undefined; systemPrompt?: string }[],
  lastPrivateFlags: null as unknown,
  moderationBehavior: 'pass' as 'pass' | 'flag' | 'block' | 'parse' | 'transport',
  completionFails: false,
  staleCompletion: false,
  moderationBusy: false,
  nextClaim: 0,
  continuationProof: 'valid' as 'valid' | 'missing' | 'mismatch',
  reviewHook: null as null | ((text: string) => Promise<void>),
  gatekeeperCalls: 0,
  rulings: [] as Record<string, unknown>[],
  proposals: [] as Record<string, unknown>[],
  gatekeeperBehavior: 'model' as 'model' | 'fallback' | 'transport',
  exceptions: [] as Record<string, unknown>[],
  bypassAudits: [] as Record<string, unknown>[],
  maintenanceTiming: 'none' as 'none' | 'afterClaim' | 'afterContext',
  auditAuthorDeleted: false,
  maintenanceFields: 'both' as 'both' | 'author',
}));

vi.mock('server-only', () => ({}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth', () => ({
  requireUser: async () => ({ id: 'user-1' }),
  requireUserForApi: async () => ({ id: 'user-1' }),
}));
vi.mock('@/lib/rate-limit', () => ({
  assertWithinRateLimit: async () => {},
  RateLimitExceededError: class extends Error {},
}));

vi.mock('@/lib/engine/beat-check', () => ({
  runBeatCheck: async () => {
    state.beatCheckCalls += 1;
    if (state.beatCheckBehavior === 'throw') {
      throw new Error('beat check exploded');
    }
    return { skipped: true, armed: [] };
  },
}));

vi.mock('@/lib/ai/api-key', () => ({
  resolveStoryApiKey: async () => ({ key: 'test-key', source: 'platform' }),
  resolvePlatformApiKey: () => ({ key: 'test-key', source: 'platform' }),
}));

vi.mock('@/lib/env', () => ({
  serverEnv: () => ({ OPENROUTER_API_KEY: 'test-key', AI_REQUEST_TIMEOUT_MS: 1000 }),
  clientEnv: {},
}));

vi.mock('@/lib/ai/usage', () => ({
  createUsageRecorder: () => ({ record: async () => {} }),
}));

// Retrieval (Phase 4) is exercised in its own test file (retrieval.test.ts) —
// here it only needs to not attempt a real embedding call, since this file's
// invariant is about the turn loop's submission-persistence guarantee, not
// retrieval ranking.
vi.mock('@/lib/memory/retrieval', () => ({
  retrieveRelevantSummaries: async () => [],
}));

class FakeStructuredOutputError extends Error {}

vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: FakeStructuredOutputError,
  ModelUnavailableError: class extends Error {},
  // Moderation always passes and validation always reports no violations in
  // this fixture — moderate.test.ts and validator.test.ts exercise their
  // respective matrices directly. Keyed by role since both go through the
  // same callStructured mock.
  callStructured: async (_deps: unknown, args: { role: string; userPrompt?: string }) => {
    state.modelPrompts.push(args);
    if (args.role === 'gatekeeper') {
      state.gatekeeperCalls++;
      if (state.reviewHook) await state.reviewHook(args.userPrompt ?? '');
      if (state.gatekeeperBehavior === 'transport') throw new Error('Gatekeeper transport failed');
      if (state.gatekeeperBehavior === 'fallback') throw new FakeStructuredOutputError('Invalid output twice');
      return { data: { verdict: 'allow_with_limits', reasoning: 'Keep the secret bounded.', imposed_limits: ['Only once.'] }, resolvedModel: 'm', usedFallbackModel: false };
    }
    if (args.role === 'moderator') {
      if (state.moderationBehavior === 'transport') throw new Error('provider secret diagnostics');
      if (state.moderationBehavior === 'parse') throw new FakeStructuredOutputError('provider secret diagnostics');
      return { data: { verdict: state.moderationBehavior, reason: 'Safe moderation reason.' }, resolvedModel: 'm', usedFallbackModel: false };
    }
    if (args.role === 'validator') {
      return { data: { violations: state.pinned ? [{ rule_id: 'private-rule', violated: true, description: 'Secret violation.', entity_id: 'secret-entity' }] : [] }, resolvedModel: 'm', usedFallbackModel: false };
    }

    return { data: { verdict: 'pass', reason: 'ok' }, resolvedModel: 'm', usedFallbackModel: false };
  },
  streamNarration: async (
    _deps: unknown,
    args: { onChunk: (text: string) => void; systemPrompt: string; userPrompt?: string },
  ) => {
    state.modelPrompts.push({ role: 'narrator', userPrompt: args.userPrompt, systemPrompt: args.systemPrompt });
    args.onChunk('partial prose so far');

    if (state.narrationBehavior === 'throw') {
      throw new Error('provider exploded mid-stream');
    }

    if (state.narrationBehavior === 'incomplete') {
      return {
        prose: 'partial prose so far',
        resolvedModel: 'm',
        usedFallbackModel: false,
        completed: false,
      };
    }

    if (state.narrationBehavior === 'turningPoint') {
      return {
        prose: 'The blades clash in the rain.\n\n[TURNING_POINT]',
        resolvedModel: 'm',
        usedFallbackModel: false,
        completed: true,
      };
    }

    if (state.narrationBehavior === 'turningPointThenResolve') {
      // Simulates a continuation turn: even if the model tries to emit the
      // marker again, the prompt for a continuation never mentions it — this
      // fixture emits it anyway to prove generateTurn ignores it regardless.
      const eligible = args.systemPrompt.includes('[TURNING_POINT]');
      return {
        prose: eligible
          ? 'The duel concludes.\n\n[TURNING_POINT]'
          : 'The duel concludes with a final blow.',
        resolvedModel: 'm',
        usedFallbackModel: false,
        completed: true,
      };
    }

    return {
      prose: 'A complete chapter.',
      resolvedModel: 'm',
      usedFallbackModel: false,
      completed: true,
    };
  },
}));

function turnRow(id: string) {
  return state.turns.get(id) ?? null;
}

// Database contracts are exercised against PostgreSQL in moderation_completion.sql.
function submissionFingerprint(id: string): string {
  return JSON.stringify(state.submissions.filter((s) => s.turn_id === id)
    .map((s) => JSON.stringify([s.content, s.proposals ?? null, s.take_as_fact ?? false])).sort());
}

function detachAttribution(timing: 'afterClaim' | 'afterContext') {
  if (state.maintenanceTiming !== timing) return;
  state.submissions = state.submissions.map((s) => ({ ...s, user_id: null,
    entity_id: state.maintenanceFields === 'both' ? null : s.entity_id }));
  if (state.maintenanceFields === 'both') state.entities.clear();
  state.members.delete('story-1:gm-author');
  state.auditAuthorDeleted = true;
  state.maintenanceTiming = 'none';
}

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const builder = {
      _filters: {} as Record<string, unknown>,
      select() {
        return builder;
      },
      eq(column: string, value: unknown) {
        builder._filters[column] = value;
        return builder;
      },
      order() {
        return builder;
      },
      limit() {
        return builder;
      },
      insert(values: Record<string, unknown>) {
        state.writes.push({ table, op: 'insert' });

        if (table === 'submissions') {
          const row = { id: `sub-${state.submissions.length + 1}`, ...values };
          state.submissions.push(row);
          return {
            select: () => ({ single: async () => ({ data: row, error: null }) }),
          };
        }

        if (table === 'canon_exceptions') {
          if (state.auditAuthorDeleted) return Promise.resolve({ error: { code: '23503', message: 'author no longer exists' } });
          if (state.bypassAudits.some((row) => row.submission_id === values.submission_id)) {
            return Promise.resolve({ error: { code: '23505', message: 'already audited' } });
          }
          state.bypassAudits.push(values);
          return Promise.resolve({ error: null });
        }

        return { select: () => ({ single: async () => ({ data: values, error: null }) }) };
      },
      update(values: Record<string, unknown>) {
        state.writes.push({ table, op: 'update', values });

        const updateBuilder = {
          _eq: {} as Record<string, unknown>,
          eq(column: string, value: unknown) {
            updateBuilder._eq[column] = value;
            return updateBuilder;
          },
          select() {
            return updateBuilder;
          },
          async single() {
            const row = state.submissions.find((s) => s.id === updateBuilder._eq.id);
            if (row) Object.assign(row, values);
            return { data: row ?? null, error: null };
          },
          async maybeSingle() {
            const id = updateBuilder._eq.id as string;
            const existing = turnRow(id);

            if (existing === null) {
              return { data: null, error: null };
            }

            // Honour the optimistic status guard the real query uses.
            if (
              updateBuilder._eq.status !== undefined &&
              existing.status !== updateBuilder._eq.status
            ) {
              return { data: null, error: null };
            }

            const next = { ...existing, ...values };
            state.turns.set(id, next);
            return { data: next, error: null };
          },
          then(resolve: (v: { error: { message: string } | null }) => void) {
            if (table === 'chapters') {
              if (state.durationWriteFails) {
                resolve({ error: { message: 'diagnostic write failed' } });
                return;
              }
              const chapter = state.chapters.get(updateBuilder._eq.id as string);
              if (chapter !== undefined) {
                state.chapters.set(updateBuilder._eq.id as string, { ...chapter, ...values });
              }
              resolve({ error: null });
              return;
            }

            const id = updateBuilder._eq.id as string;
            const existing = turnRow(id);

            if (existing !== null) {
              state.turns.set(id, { ...existing, ...values });
            }

            resolve({ error: null });
          },
        };

        return updateBuilder;
      },
      async maybeSingle() {
        if (table === 'gatekeeper_rulings') {
          return { data: state.rulings.find((row) => Object.entries(builder._filters).every(([k, v]) => row[k] === v)) ?? null, error: null };
        }
        if (table === 'story_members') {
          const key = `${builder._filters.story_id}:${builder._filters.user_id}`;
          const role = state.members.get(key);
          return {
            data: role !== undefined ? { user_id: builder._filters.user_id, role } : null,
            error: null,
          };
        }

        if (table === 'stories') return { data: { owner_id: state.storyOwnerId, universe_id: state.pinned ? 'universe-private' : null, universe_version: state.pinned ? 1 : null }, error: null };
        if (table === 'universes') return { data: { owner_id: state.storyOwnerId }, error: null };
        if (table === 'universe_version_private') {
          return { data: state.pinned ? { validation_rules: [{ id: 'private-rule', source: 'user', severity: 'warn', visibility: 'gm', check: 'Secret check.' }], canon_documents: { source: 'Secret canon.' } } : null, error: state.privateReadError ? { message: 'private read unavailable' } : null };
        }
        if (table === 'universe_versions') {
          return { data: state.pinned ? { context_policy: {}, entity_schema: { entity_types: {} }, progression_model: 'none', validation_rules: [], canon_bible_summary: null, canon_bible_rules_only: null } : null, error: null };
        }
        if (table === 'turns') {
          return { data: turnRow(builder._filters.id as string), error: null };
        }

        if (table === 'submissions') {
          const found = state.submissions.find((row) => row.id === builder._filters.id);
          return { data: found ?? null, error: null };
        }

        if (table === 'entities') {
          const found = state.entities.get(builder._filters.id as string);
          return { data: found ?? null, error: null };
        }

        return { data: null, error: null };
      },
      async single() {
        if (table === 'turns') return { data: turnRow(builder._filters.id as string), error: null };
        if (table === 'stories') {
          return {
            data: {
              title: 'Test Story',
              world_ledger: {},
              model_config: null,
              turn_config: state.storyTurnConfig,
              content_rating: 'teen',
              conflict_policy: 'narrative_priority',
              owner_id: state.storyOwnerId,
              universe_id: state.pinned ? 'universe-private' : null,
              universe_version: state.pinned ? 1 : null,
            },
            error: null,
          };
        }

        if (table === 'chapters') {
          const found = state.chapters.get(builder._filters.id as string);
          return { data: found ?? null, error: null };
        }

        return { data: null, error: null };
      },
      then(resolve: (v: { data: unknown[]; error: null; count?: number }) => void) {
        if (table === 'canon_exceptions') {
          detachAttribution('afterContext');
          resolve({ data: state.exceptions, error: null });
          return;
        }
        if (table === 'submissions') {
          const rows = state.submissions.filter(
            (row) => row.turn_id === builder._filters.turn_id,
          );
          resolve({ data: rows, error: null, count: rows.length });
          return;
        }

        resolve({ data: [], error: null, count: 0 });
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      rpc(name: string, args: Record<string, unknown>) {
        state.writes.push({ table: `rpc:${name}`, op: 'call' });

        if (name === 'record_gatekeeper_ruling') {
          let saved = state.rulings.find((r) => r.turn_id === args.p_turn_id && r.submission_id === args.p_submission_id && r.input_hash === args.p_input_hash);
          if (!saved) {
            saved = Object.fromEntries(Object.entries(args).map(([k, v]) => [k.slice(2), v]));
            saved.adjudication_revision = state.rulings.filter((r) => r.submission_id === saved!.submission_id).length + 1;
            state.rulings.push(saved);
          }
          if (!state.proposals.some((p) => p.turn_id === saved!.turn_id && p.submission_id === saved!.submission_id && p.adjudication_revision === saved!.adjudication_revision)) {
            const verdict = saved.verdict as Record<string, unknown>;
            state.proposals.push({ turn_id: saved.turn_id, submission_id: saved.submission_id, adjudication_revision: saved.adjudication_revision,
              verdict: verdict.verdict, reasoning: saved.private_context ? 'A GM-only rule was considered in this ruling.' : verdict.reasoning,
              imposed_limits: saved.private_context ? null : verdict.imposed_limits ?? null,
              suggested_alternative: saved.private_context ? null : verdict.suggested_alternative ?? null,
              narrative_cost: saved.private_context ? null : verdict.narrative_cost ?? null });
          }
          return { data: saved, error: null };
        }
        if (['recover_turn_moderation' , 'begin_turn_moderation', 'complete_turn_moderation', 'fail_turn_moderation', 'claim_moderated_generation'].includes(name)) {
          const id = args.p_turn_id as string;
          const target = turnRow(id);
          if (!target || !state.members.has(`${target.story_id}:${args.p_actor_id}`)) {
            return { data: null, error: { message: 'actor refused' } };
          }
          const save = (patch: Record<string, unknown>) => {
            const row = { ...target, ...patch };
            state.turns.set(id, row);
            return { data: row, error: null };
          };
          if (name === 'recover_turn_moderation') {
            const role = state.members.get(`${target.story_id}:${args.p_actor_id}`);
            if (!['owner', 'gm'].includes(role!)) return { data: null, error: { message: 'actor refused' } };
            if (target.status !== 'locked' || (target.moderation_claim && Date.parse(String(target.moderation_claim_until)) > Date.now())) {
              return { data: null, error: null };
            }
            return save({ status: 'failed', failure_reason: 'moderation_pending', moderation_status: null,
              moderation_reason: null, moderation_claim: null, moderation_claim_until: null });
          }
          if (name === 'begin_turn_moderation') {
            if (state.moderationBusy || target.moderation_claim || target.status !== (args.p_lock ? 'open' : 'failed')) return { data: null, error: null };
            return save({ status: args.p_lock ? 'locked' : 'failed', moderation_status: null, moderation_reason: null,
              failure_reason: 'moderation_pending', moderation_claim: `claim-${++state.nextClaim}`,
              moderation_input_hash: submissionFingerprint(id),
              moderation_config: { content_rating: 'teen', model_config: null } });
          }
          if (name === 'complete_turn_moderation') {
            if (state.completionFails) return { data: null, error: { message: 'database failure' } };
            if (state.staleCompletion) {
              state.turns.set(id, { ...target, status: 'failed', moderation_claim: 'newer-claim', moderation_status: null });
              return { data: null, error: null };
            }
            if (target.moderation_claim !== args.p_claim || target.moderation_input_hash !== submissionFingerprint(id)) return { data: null, error: null };
            return save({ moderation_status: args.p_verdict, moderation_reason: args.p_reason,
              moderation_claim: null, failure_reason: null, status: args.p_verdict === 'block' ? 'open' : target.status });
          }
          if (name === 'fail_turn_moderation') {
            if (target.moderation_claim !== args.p_claim) return { data: null, error: null };
            return save({ status: 'failed', moderation_status: null, moderation_claim: null, failure_reason: 'moderation_pending' });
          }
          if (!['locked', 'failed'].includes(target.status as string) || target.moderation_claim) return { data: null, error: null };
          if (!['pass', 'flag'].includes(target.moderation_status as string) || target.moderation_input_hash !== submissionFingerprint(id)) {
            save({ status: 'failed', moderation_status: null, failure_reason: 'moderation_pending' });
            return { data: null, error: null };
          }
          const result = save({ status: 'generating', attempt_count: Number(target.attempt_count) + 1 });
          detachAttribution('afterClaim');
          return result;
        }

        if (name === 'load_private_universe_for_story') {
          return { maybeSingle: async () => ({
            data: state.pinned ? { validation_rules: [{ id: 'private-rule', source: 'user', severity: 'warn', visibility: 'gm', check: 'Secret check.' }], canon_documents: { source: 'Secret canon.' } } : null,
            error: state.privateReadError ? { message: 'private read unavailable' } : null,
          }) };
        }

        if (name === 'publish_chapter' || name === 'publish_chapter_with_private_flags') {
          state.lastPrivateFlags = args.p_private_flags ?? null;
          const id = args.p_turn_id as string;
          const existing = turnRow(id);
          state.turns.set(id, { ...existing, status: 'published' });

          const chapterId = `chapter-${state.nextChapterNumber}`;
          const chapter = {
            id: chapterId,
            story_id: existing?.story_id,
            turn_id: id,
            turn_number: existing?.turn_number ?? state.nextChapterNumber,
            turn_mode: existing?.mode ?? 'action',
            prose: args.p_prose,
            validation_report: args.p_validation_report,
            continues_chapter_id: existing?.continues_chapter_id ?? null,
          };
          state.chapters.set(chapterId, chapter);
          state.nextChapterNumber += 1;

          return { data: chapter, error: null };
        }

        if (name === 'continue_fight_turn') {
          if (state.continueFightBehavior === 'notFound') {
            return { data: null, error: { message: 'chapter not found' } };
          }

          const originChapterId = args.p_chapter_id as string;
          const originChapter = state.chapters.get(originChapterId);
          const originTurn = originChapter?.turn_id !== undefined ? turnRow(originChapter.turn_id as string) : null;

          const id = `turn-${state.turns.size + 1}`;
          const row = {
            id,
            story_id: args.p_story_id,
            turn_number: state.turns.size + 1,
            mode: originChapter?.turn_mode ?? 'action',
            scene_setup: null,
            status: 'locked',
            partial_prose: null,
            failure_reason: null,
            attempt_count: 0,
            continues_chapter_id: originChapterId,
          };
          state.turns.set(id, row);

          const originSubmissions = state.submissions.filter((sub) => sub.turn_id === originTurn?.id);
          for (const sub of originSubmissions) {
            state.submissions.push({ ...sub, id: `sub-${state.submissions.length + 1}`, turn_id: id });
          }

          const verified = state.continuationProof === 'valid' && originTurn?.moderation_input_hash === submissionFingerprint(id);
          Object.assign(row, verified ? {
            moderation_status: originTurn?.moderation_status,
            moderation_reason: originTurn?.moderation_reason,
            moderation_input_hash: submissionFingerprint(id),
            moderation_source_turn_id: originTurn?.id,
            moderation_config: originTurn?.moderation_config,
          } : { status: 'failed', failure_reason: 'moderation_pending' });

          return { data: row, error: null };
        }

        if (name === 'open_turn') {
          const id = `turn-${state.turns.size + 1}`;
          const row = {
            id,
            story_id: args.p_story_id,
            turn_number: state.turns.size + 1,
            mode: args.p_mode,
            scene_setup: args.p_scene_setup ?? null,
            status: 'open',
            partial_prose: null,
            failure_reason: null,
            attempt_count: 0,
          };
          state.turns.set(id, row);
          return { data: row, error: null };
        }

        return { data: null, error: null };
      },
    }),
    createClient: async () => ({}),
  };
});

describe('campaign prompt context helpers', () => {
  it('resolves unique character participants in first-submission order', async () => {
    const { resolveTurnParticipants } = await import('@/lib/engine/turns');
    const entities = [
      { id: 'b', type: 'character', name: 'Rell', status: 'active', data: {} },
      { id: 'a', type: 'character', name: 'Aya', status: 'active', data: {} },
      { id: 'place', type: 'location', name: 'Archive', status: 'active', data: {} },
    ];

    expect(resolveTurnParticipants(['a', 'b', 'a', null, 'place', 'missing'], entities)).toEqual([
      { name: 'Aya' },
      { name: 'Rell' },
    ]);
  });

  it('uses the first character resource label and falls back to its key', async () => {
    const { resolveResourceLabel } = await import('@/lib/engine/turns');
    expect(resolveResourceLabel({
      entity_types: {
        character: {
          label: 'Character',
          fields: [
            { key: 'name', label: 'Name', type: 'string' },
            { key: 'focus', label: 'Focus', type: 'resource', max: 10 },
            { key: 'stamina', label: 'Stamina', type: 'resource', max: 20 },
          ],
        },
      },
    })).toBe('Focus');

    expect(resolveResourceLabel({
      entity_types: {
        character: {
          label: 'Character',
          fields: [{ key: 'resolve', type: 'resource', max: 5 }],
        },
      },
    })).toBe('resolve');
    expect(resolveResourceLabel(null)).toBeNull();
  });
});

const STORY = 'story-1';
const USER = 'user-1';
const TURN = 'turn-1';

beforeEach(() => {
  state.turns.clear();
  state.chapters.clear();
  state.submissions.length = 0;
  state.entities.clear();
  state.writes.length = 0;
  state.members.clear();
  // Owner-run, GM-less story is the default fixture — matches every prior
  // Phase 1-4 test's implicit assumption that USER can do everything.
  state.members.set(`${STORY}:${USER}`, 'owner');
  state.narrationBehavior = 'succeed';
  state.storyTurnConfig = {};
  state.storyOwnerId = USER;
  state.nextChapterNumber = 1;
  state.continueFightBehavior = 'succeed';
  state.durationWriteFails = false;
  state.beatCheckBehavior = 'succeed';
  state.beatCheckCalls = 0;
  state.pinned = false;
  state.privateReadError = false;
  state.modelPrompts = [];
  state.lastPrivateFlags = null;
  state.moderationBehavior = 'pass';
  state.completionFails = false;
  state.staleCompletion = false;
  state.moderationBusy = false;
  state.nextClaim = 0;
  state.continuationProof = 'valid';
  state.gatekeeperCalls = 0;
  state.rulings = [];
  state.proposals = [];
  state.exceptions = [];
  state.bypassAudits = [];
  state.gatekeeperBehavior = 'model';
  state.maintenanceTiming = 'none';
  state.auditAuthorDeleted = false;
  state.maintenanceFields = 'both';

  state.turns.set(TURN, {
    id: TURN,
    story_id: STORY,
    turn_number: 1,
    mode: 'freeform',
    scene_setup: null,
    status: 'open',
    partial_prose: null,
    failure_reason: null,
    attempt_count: 0,
    continues_chapter_id: null,
  });
});


it('review: retry must not overlap an unfinished sibling Gatekeeper call after an ordinary failure', async () => {
  const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');
  await createSubmission(TURN, USER, { content: 'A', entityId: null, proposal: 'Action A' });
  await createSubmission(TURN, USER, { content: 'B', entityId: null, proposal: 'Action B' });
  await lockTurn(TURN, USER);
  let release!: () => void;
  const pending = new Promise<void>((resolve) => { release = resolve; });
  state.reviewHook = async (text) => {
    if (text.includes('Action A')) throw new Error('ordinary transport failure');
    await pending;
  };
  let settled = false;
  const outcome = generateTurn(TURN, USER).then(
    () => { settled = true; return null; },
    (error: unknown) => { settled = true; return error; },
  );
  try {
    await vi.waitFor(() => expect(state.gatekeeperCalls).toBe(2));
    expect(settled).toBe(false);
    expect(turnRow(TURN)?.status).toBe('generating');
    console.log('Before sibling release:', JSON.stringify({status: turnRow(TURN)?.status, calls: state.gatekeeperCalls, saved: state.rulings.length, settled}));
  } finally {
    release();
    await outcome;
  }
  expect(await outcome).toBeInstanceOf(Error);
  expect((await outcome as Error).message).toBe('ordinary transport failure');
  expect(turnRow(TURN)?.status).toBe('failed');
  expect(state.rulings).toHaveLength(1);
  state.reviewHook = null;
  await generateTurn(TURN, USER);
  console.log('After immediate retry:', JSON.stringify({status: turnRow(TURN)?.status, calls: state.gatekeeperCalls, saved: state.rulings.length}));
  expect(state.rulings).toHaveLength(2);
  expect(state.proposals).toHaveLength(2);
  expect(state.gatekeeperCalls).toBe(3); // Original A/B, then only failed A; B should finish before retry opens.
});
