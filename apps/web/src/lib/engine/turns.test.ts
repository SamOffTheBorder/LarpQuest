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
  apiKey: 'test-key',
  retrievalCalls: 0,
  retrievalFails: false,
  retrievedChapters: 5,
  pollConfirmation: { data: null as unknown, error: null as { message: string } | null },
  turns: new Map<string, Record<string, unknown>>(),
  chapters: new Map<string, Record<string, unknown>>(),
  // Rows served to the recent-chapters context query (honours is(col, null)).
  recentChapterRows: [] as Record<string, unknown>[],
  submissions: [] as Record<string, unknown>[],
  entities: new Map<string, Record<string, unknown>>(),
  /** key: `${storyId}:${userId}` -> role */
  members: new Map<string, string>(),
  /** Every table mutated, in order. Submissions must never appear. */
  writes: [] as { table: string; op: string; values?: Record<string, unknown> }[],
  narrationBehavior: 'succeed' as 'succeed' | 'throw' | 'incomplete' | 'turningPoint' | 'turningPointThenResolve',
  storyTurnConfig: {} as Record<string, unknown>,
  storyOwnerId: 'user-1',
  storyModelConfig: null as Record<string, unknown> | null,
  invalidBatch: false,
  invalidBatchSubmission: null as string | null,
  batchAttempts: 0,
  gatekeeperUsage: [] as Record<string, unknown>[],
  nextChapterNumber: 1,
  continueFightBehavior: 'succeed' as 'succeed' | 'notFound',
  durationWriteFails: false,
  beatCheckBehavior: 'succeed' as 'succeed' | 'throw',
  beatCheckCalls: 0,
  pinned: false,
  pinnedVersion: 1,
  versionSchemas: {} as Record<number, unknown>,
  loadedVersions: [] as { version: number; keys: string[] }[],
  privateReadError: false,
  modelPrompts: [] as { role: string; userPrompt?: string | undefined; systemPrompt?: string }[],
  lastPrivateFlags: null as unknown,
  moderationBehavior: 'pass' as 'pass' | 'flag' | 'block' | 'parse' | 'transport',
  completionFails: false,
  staleCompletion: false,
  moderationBusy: false,
  nextClaim: 0,
  continuationProof: 'valid' as 'valid' | 'missing' | 'mismatch',
  gatekeeperCalls: 0,
  gatekeeperHook: null as ((attempt: number) => Promise<void>) | null,
  bypassAuditPending: null as Promise<void> | null,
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

const illustration = vi.hoisted(() => ({ after: vi.fn(), autoIllustrateChapter: vi.fn() }));
vi.mock('next/server', () => ({ after: illustration.after }));
vi.mock('@/lib/engine/chapter-illustration', () => ({ autoIllustrateChapter: illustration.autoIllustrateChapter }));
const kick = vi.hoisted(() => ({ drain: vi.fn(), extract: vi.fn(), memory: vi.fn() }));
vi.mock('@/lib/worker/drain', () => ({ drainQueue: kick.drain }));
vi.mock('@/lib/engine/extraction-worker', () => ({ runOneExtraction: kick.extract }));
vi.mock('@/lib/engine/memory-worker', () => ({ runOneMemoryJob: kick.memory }));
vi.mock('./universe-version-loader', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./universe-version-loader')>();
  return {
    ...actual,
    loadMergedUniverseVersion: async (...args: Parameters<typeof actual.loadMergedUniverseVersion>) => {
      const result = await actual.loadMergedUniverseVersion(...args);
      const types = (result?.entitySchema.entity_types ?? {}) as Record<string, { fields: { key: string }[] }>;
      state.loadedVersions.push({ version: args[2], keys: types.hero?.fields.map((field) => field.key) ?? [] });
      return result;
    },
  };
});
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
  resolveStoryApiKey: async () => ({ key: state.apiKey, source: 'platform' }),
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
  retrieveRelevantSummaries: async () => {
    state.retrievalCalls++;
    if (state.retrievalFails) throw new Error('embedding failed');
    return [];
  },
}));

class FakeStructuredOutputError extends Error {}

vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: FakeStructuredOutputError,
  ModelUnavailableError: class extends Error {},
  // Moderation always passes and validation always reports no violations in
  // this fixture — moderate.test.ts and validator.test.ts exercise their
  // respective matrices directly. Keyed by role since both go through the
  // same callStructured mock.
  callStructured: async (_deps: unknown, args: { role: string; userPrompt?: string; systemPrompt?: string; schema?: { parse: (value: unknown) => unknown } }) => {
    state.modelPrompts.push(args);
    if (args.role === 'gatekeeper') {
      state.gatekeeperCalls++;
      await state.gatekeeperHook?.(state.gatekeeperCalls);
      if (state.gatekeeperBehavior === 'transport') throw new Error('Gatekeeper transport failed');
      if (args.systemPrompt?.includes('Return an actions array')) {
        const ids = [...String(args.userPrompt).matchAll(/## Submission id\n<untrusted[^>]*>\n([^\n]+)/g)].map((match) => match[1]!);
        const invalid = state.invalidBatch || ids.includes(state.invalidBatchSubmission ?? "");
        for (let attempt = 0; attempt < 2; attempt++) {
          state.batchAttempts++;
          state.gatekeeperUsage.push({ role: 'gatekeeper', model: 'm', succeeded: !invalid });
          try {
            const data = args.schema!.parse({ actions: invalid ? [] : ids.map((submission_id) => ({
              submission_id, verdict: 'allow_with_limits', reasoning: `Full ruling for ${submission_id}.`, imposed_limits: ['Only once.'],
              suggested_alternative: 'Wait.', narrative_cost: 'Time.',
            })).reverse() });
            return { data, resolvedModel: 'm', usedFallbackModel: false };
          } catch {
            if (attempt === 1) throw new FakeStructuredOutputError('Invalid batch output twice');
          }
        }
      }
      state.gatekeeperUsage.push({ role: 'gatekeeper', model: 'm', succeeded: state.gatekeeperBehavior !== 'fallback' });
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
      _nulls: [] as string[],
      select() {
        return builder;
      },
      eq(column: string, value: unknown) {
        builder._filters[column] = value;
        return builder;
      },
      is(column: string, value: unknown) {
        if (value === null) builder._nulls.push(column);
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
          if (state.bypassAuditPending) return state.bypassAuditPending.then(() => {
            state.bypassAudits.push(values);
            return { error: null };
          });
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

        if (table === 'stories') return { data: { owner_id: state.storyOwnerId, universe_id: state.pinned ? 'universe-private' : null, universe_version: state.pinned ? state.pinnedVersion : null }, error: null };
        if (table === 'universes') return { data: { owner_id: state.storyOwnerId }, error: null };
        if (table === 'universe_version_private') {
          return { data: state.pinned ? { validation_rules: [{ id: 'private-rule', source: 'user', severity: 'warn', visibility: 'gm', check: 'Secret check.' }], canon_documents: { source: 'Secret canon.' } } : null, error: state.privateReadError ? { message: 'private read unavailable' } : null };
        }
        if (table === 'universe_versions') {
          return { data: state.pinned ? { context_policy: { retrieved_chapters: state.retrievedChapters }, entity_schema: state.versionSchemas[builder._filters.version as number] ?? { entity_types: {} }, progression_model: 'none', validation_rules: [], canon_bible_summary: null, canon_bible_rules_only: null } : null, error: null };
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
              model_config: state.storyModelConfig,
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

        if (table === 'entities') { resolve({ data: [...state.entities.values()], error: null }); return; }
        if (table === 'chapters' && state.recentChapterRows.length > 0) {
          const rows = state.recentChapterRows.filter((row) =>
            builder._nulls.every((column) => (row[column] ?? null) === null),
          );
          rows.sort((a, b) => Number(b.turn_number) - Number(a.turn_number));
          resolve({ data: rows.slice(0, 5), error: null, count: rows.length });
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

        if (name === 'confirm_creator_poll') return state.pollConfirmation;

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
  state.apiKey = 'test-key';
  state.retrievalCalls = 0;
  state.retrievalFails = false;
  state.retrievedChapters = 5;
  state.turns.clear();
  state.chapters.clear();
  state.recentChapterRows = [];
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
  state.storyModelConfig = null;
  state.invalidBatch = false;
  state.invalidBatchSubmission = null;
  state.batchAttempts = 0;
  state.gatekeeperUsage = [];
  state.nextChapterNumber = 1;
  state.continueFightBehavior = 'succeed';
  state.durationWriteFails = false;
  state.beatCheckBehavior = 'succeed';
  state.beatCheckCalls = 0;
  state.pinned = false;
  state.pinnedVersion = 1;
  state.versionSchemas = {};
  state.loadedVersions = [];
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
  state.gatekeeperHook = null;
  state.bypassAuditPending = null;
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

describe('submissions', () => {
  it('accepts a submission while the turn is open', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    const submission = await createSubmission(TURN, USER, {
      content: 'I search the ruin.',
      entityId: null,
    });

    expect(submission.content).toBe('I search the ruin.');
    expect(state.submissions).toHaveLength(1);
  });

  it('rejects a submission once the turn is locked', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    state.turns.set(TURN, { ...turnRow(TURN), status: 'locked' });

    await expect(
      createSubmission(TURN, USER, { content: 'Too late.', entityId: null }),
    ).rejects.toThrow(/locked/);
  });

  it('allows a blank GM story action', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    const submission = await createSubmission(TURN, USER, { content: '   ', entityId: null });
    expect(submission.content).toBe('');
    expect(state.writes).toHaveLength(1);
  });

  it('rejects an empty character action before any database work', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    await expect(createSubmission(TURN, USER, { content: '   ', entityId: '11111111-1111-4111-8111-111111111111' })).rejects.toThrow();

    expect(state.writes).toHaveLength(0);
  });
});

describe('lock', () => {
  it('rejects a lock with no submissions', async () => {
    const { lockTurn } = await import('@/lib/engine/turns');

    await expect(lockTurn(TURN, USER)).rejects.toThrow(/no submissions/);
    expect(turnRow(TURN)?.status).toBe('open');
  });

  it('locks an open turn that has a submission', async () => {
    const { createSubmission, lockTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    const locked = await lockTurn(TURN, USER);

    expect(locked.status).toBe('locked');
  });

  it('rejects an invalid transition', async () => {
    const { lockTurn } = await import('@/lib/engine/turns');

    state.turns.set(TURN, { ...turnRow(TURN), status: 'published' });

    await expect(lockTurn(TURN, USER)).rejects.toThrow(/Invalid turn transition/);
  });
});

describe('role gates', () => {
  const PLAYER = 'player-1';

  beforeEach(() => {
    state.members.set(`${STORY}:${PLAYER}`, 'player');
  });

  it('player cannot open a turn', async () => {
    const { openTurn } = await import('@/lib/engine/turns');

    await expect(openTurn(STORY, PLAYER)).rejects.toThrow(/required roles/);
  });

  it('player cannot manually lock a turn', async () => {
    const { createSubmission, lockTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });

    await expect(lockTurn(TURN, PLAYER)).rejects.toThrow(/required roles/);
  });

  it('deadline-sourced lock bypasses the role check', async () => {
    const { createSubmission, lockTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });

    const locked = await lockTurn(TURN, PLAYER, { source: 'deadline' });
    expect(locked.status).toBe('locked');
  });

  it('owner-run, GM-less story still opens and locks normally', async () => {
    const { openTurn, createSubmission, lockTurn } = await import('@/lib/engine/turns');

    // TURN already open from beforeEach; lock it first so a second open is legal.
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);
    state.turns.set(TURN, { ...turnRow(TURN), status: 'published' });

    const opened = await openTurn(STORY, USER);
    expect(opened.status).toBe('open');
  });
});

describe('turn mode resolution on open', () => {
  beforeEach(() => {
    // Publish the fixture turn so a second open is legal.
    state.turns.set(TURN, { ...turnRow(TURN), status: 'published' });
  });

  it('uses the story active mode when none is passed explicitly', async () => {
    const { openTurn } = await import('@/lib/engine/turns');

    state.storyTurnConfig = { active_mode: 'action' };

    const opened = await openTurn(STORY, USER);
    expect(opened.mode).toBe('action');
  });

  it('defaults to freeform when the story has no active_mode set', async () => {
    const { openTurn } = await import('@/lib/engine/turns');

    state.storyTurnConfig = {};

    const opened = await openTurn(STORY, USER);
    expect(opened.mode).toBe('freeform');
  });

  it('an explicit mode option overrides the story active mode', async () => {
    const { openTurn } = await import('@/lib/engine/turns');

    state.storyTurnConfig = { active_mode: 'action' };

    const opened = await openTurn(STORY, USER, { mode: 'dialogue' });
    expect(opened.mode).toBe('dialogue');
  });

  it('rejects an unregistered active mode rather than writing it', async () => {
    const { openTurn } = await import('@/lib/engine/turns');

    state.storyTurnConfig = { active_mode: 'tactical' };

    await expect(openTurn(STORY, USER)).rejects.toThrow(/Unknown turn mode/);
  });
});

describe('entity control on submissions', () => {
  const CONTROLLER = 'controller-1';
  const OTHER_PLAYER = 'other-player-1';
  const ENTITY = '11111111-1111-4111-8111-111111111111';
  const UNCLAIMED_ENTITY = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    state.members.set(`${STORY}:${CONTROLLER}`, 'player');
    state.members.set(`${STORY}:${OTHER_PLAYER}`, 'player');
    state.entities.set(ENTITY, { id: ENTITY, controlled_by: CONTROLLER });
  });

  it('the controller can submit for their entity', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    const submission = await createSubmission(TURN, CONTROLLER, {
      content: 'I strike.',
      entityId: ENTITY,
    });

    expect(submission.entityId).toBe(ENTITY);
  });

  it('a non-controller, non-GM cannot submit for a claimed entity', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    await expect(
      createSubmission(TURN, OTHER_PLAYER, { content: 'I strike.', entityId: ENTITY }),
    ).rejects.toThrow(/does not control entity/);
  });

  it('owner/gm can submit for any entity, including one claimed by someone else', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    const submission = await createSubmission(TURN, USER, {
      content: 'The GM narrates for this character.',
      entityId: ENTITY,
    });

    expect(submission.entityId).toBe(ENTITY);
  });

  it('a player cannot submit for an unclaimed entity they were never cast in', async () => {
    const { createSubmission, NotEntityControllerError } = await import('@/lib/engine/turns');
    state.entities.set(UNCLAIMED_ENTITY, { id: UNCLAIMED_ENTITY, controlled_by: null });

    await expect(
      createSubmission(TURN, OTHER_PLAYER, { content: 'I step in.', entityId: UNCLAIMED_ENTITY }),
    ).rejects.toThrow(NotEntityControllerError);
  });

  it('owner/gm can submit for an unclaimed entity, narrating an NPC', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');
    state.entities.set(UNCLAIMED_ENTITY, { id: UNCLAIMED_ENTITY, controlled_by: null });

    const submission = await createSubmission(TURN, USER, {
      content: 'The innkeeper looks up.',
      entityId: UNCLAIMED_ENTITY,
    });

    expect(submission.entityId).toBe(UNCLAIMED_ENTITY);
  });
});

describe('memory retrieval during generation', () => {
  it('skips retrieval without a key and still generates', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('./turns');
    await createSubmission(TURN, USER, { content: 'I climb the tower.', entityId: null });
    await lockTurn(TURN, USER);
    state.apiKey = '';
    state.retrievalFails = true;
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await generateTurn(TURN, USER);
      expect(state.retrievalCalls).toBe(0);
      expect(state.modelPrompts.some((p) => p.role === 'narrator')).toBe(true);
      expect(log).toHaveBeenCalledOnce();
      expect(log).toHaveBeenCalledWith('Memory search of older chapters was skipped: no embedding provider is configured for this story.', { storyId: STORY, turnId: TURN });
    } finally { log.mockRestore(); }
  });

  it.each(['no query', 'zero policy'] as const)('does not retrieve or log with %s', async (condition) => {
    const { createSubmission, lockTurn, generateTurn } = await import('./turns');
    if (condition === 'zero policy') { state.pinned = true; state.retrievedChapters = 0; }
    await createSubmission(TURN, USER, { content: 'I climb the tower.', entityId: null });
    await lockTurn(TURN, USER);
    if (condition === 'no query') {
      state.submissions[0]!.content = '';
      state.turns.get(TURN)!.moderation_input_hash = submissionFingerprint(TURN);
    }
    state.apiKey = '';
    const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await generateTurn(TURN, USER);
      expect(state.retrievalCalls).toBe(0);
      expect(log).not.toHaveBeenCalled();
    } finally { log.mockRestore(); }
  });

  it('propagates retrieval failures when a key exists', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('./turns');
    await createSubmission(TURN, USER, { content: 'I climb the tower.', entityId: null });
    await lockTurn(TURN, USER);
    state.retrievalFails = true;
    await expect(generateTurn(TURN, USER)).rejects.toThrow('embedding failed');
    expect(state.retrievalCalls).toBe(1);
  });
});

describe('generation failure', () => {
  it('preserves submissions when generation throws', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I climb the tower.', entityId: null });
    await lockTurn(TURN, USER);

    const originals = structuredClone(state.submissions);

    state.narrationBehavior = 'throw';
    state.writes.length = 0;

    await expect(generateTurn(TURN, USER)).rejects.toThrow(/exploded/);

    expect(state.submissions).toHaveLength(1);
    expect(state.submissions[0]?.content).toBe('I climb the tower.');
    expect(state.submissions).toEqual(originals);

    // The failure path must not have written to submissions at all.
    expect(state.writes.filter((w) => w.table === 'submissions')).toHaveLength(0);
  });

  it('retains partial prose and the reason on the failed turn', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I run.', entityId: null });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();

    const failed = turnRow(TURN);
    expect(failed?.status).toBe('failed');
    expect(failed?.partial_prose).toBe('partial prose so far');
    expect(failed?.failure_reason).toMatch(/exploded/);
  });

  it('treats an incomplete stream as a failure but keeps the prose', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I listen.', entityId: null });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'incomplete';
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/ended before completing/);

    expect(turnRow(TURN)?.partial_prose).toBe('partial prose so far');
    expect(state.submissions).toHaveLength(1);
  });

  it('survives repeated failures with submissions intact', async () => {
    const { createSubmission, lockTurn, generateTurn, retryTurn } = await import(
      '@/lib/engine/turns'
    );

    await createSubmission(TURN, USER, { content: 'I hold the line.', entityId: null });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'throw';

    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    await expect(retryTurn(TURN, USER)).rejects.toThrow();
    await expect(retryTurn(TURN, USER)).rejects.toThrow();

    expect(state.submissions).toHaveLength(1);
    expect(state.submissions[0]?.content).toBe('I hold the line.');
    expect(turnRow(TURN)?.attempt_count).toBe(3);
  });
});

describe('generation duration diagnostics', () => {
  it('records a non-negative duration after publication', async () => {
    const { createSubmission, generateTurn, lockTurn } = await import('@/lib/engine/turns');
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);

    const result = await generateTurn(TURN, USER);
    expect(result.generationDurationMs).toBeGreaterThanOrEqual(0);
    expect(state.chapters.get(result.chapterId)?.generation_duration_ms).toBe(result.generationDurationMs);
  });

  it('keeps the published chapter when the diagnostic duration write fails', async () => {
    const { createSubmission, generateTurn, lockTurn } = await import('@/lib/engine/turns');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    state.durationWriteFails = true;
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);

    const result = await generateTurn(TURN, USER);
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.chapters.get(result.chapterId)?.generation_duration_ms).toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(
      'Failed to record chapter generation duration',
      expect.objectContaining({ chapterId: result.chapterId }),
    );
    errorSpy.mockRestore();
  });

  it('runs the beat check after publication and keeps the chapter published when it throws', async () => {
    const { createSubmission, generateTurn, lockTurn } = await import('@/lib/engine/turns');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    state.beatCheckBehavior = 'throw';
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);

    const result = await generateTurn(TURN, USER);

    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.beatCheckCalls).toBe(1);
    expect(errorSpy).toHaveBeenCalledWith(
      'beat check failed',
      expect.objectContaining({ chapterId: result.chapterId }),
    );
    errorSpy.mockRestore();
  });
});

describe('post-publish extraction kick', () => {
  it('schedules the kick via after() on successful publish only', async () => {
    const { createSubmission, generateTurn, lockTurn } = await import('@/lib/engine/turns');
    illustration.after.mockReset();
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    // one after() for illustration, one for the extraction kick
    expect(illustration.after).toHaveBeenCalledTimes(2);
  });

  it('does not schedule anything when generation fails', async () => {
    const { createSubmission, generateTurn, lockTurn } = await import('@/lib/engine/turns');
    illustration.after.mockReset();
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    expect(illustration.after).not.toHaveBeenCalled();
  });
});

describe('scheduleExtractionKick', () => {
  beforeEach(() => {
    illustration.after.mockReset();
    kick.drain.mockReset().mockResolvedValue({});
  });

  it('drains extraction then memory inside after()', async () => {
    const { scheduleExtractionKick } = await import('@/lib/engine/turns');
    illustration.after.mockImplementation(() => undefined);
    scheduleExtractionKick('s1');
    expect(kick.drain).not.toHaveBeenCalled();
    await (illustration.after.mock.calls[0]![0] as () => Promise<void>)();
    expect(kick.drain).toHaveBeenCalledTimes(2);
    // Runner identity and order: extraction first, memory second.
    kick.drain.mockReset().mockResolvedValue({});
    kick.extract.mockReset().mockResolvedValue({ claimed: false });
    kick.memory.mockReset().mockResolvedValue({ claimed: false });
    const order: string[] = [];
    kick.drain.mockImplementation(async (runner: () => Promise<unknown>) => {
      await runner();
      return {};
    });
    kick.extract.mockImplementation(async () => {
      order.push('extraction');
      return { claimed: false };
    });
    kick.memory.mockImplementation(async () => {
      order.push('memory');
      return { claimed: false };
    });
    illustration.after.mockClear();
    scheduleExtractionKick('s1');
    await (illustration.after.mock.calls[0]![0] as () => Promise<void>)();
    expect(order).toEqual(['extraction', 'memory']);
  });

  it('serialises concurrent kicks: runners never interleave', async () => {
    const { scheduleExtractionKick } = await import('@/lib/engine/turns');
    // Warm the dynamic-import cache so both kicks resolve the mocked modules.
    await Promise.all([import('@/lib/worker/drain'), import('@/lib/engine/extraction-worker'), import('@/lib/engine/memory-worker'), import('@/lib/worker/single-flight')]);
    const events: string[] = [];
    kick.drain.mockImplementation(async (runner: () => Promise<unknown>) => {
      await runner();
      return {};
    });
    const slow = (name: string) => async () => {
      events.push(`${name}:start`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push(`${name}:end`);
      return { claimed: false };
    };
    kick.extract.mockReset().mockImplementation(slow('extraction'));
    kick.memory.mockReset().mockImplementation(slow('memory'));
    illustration.after.mockImplementation(() => undefined);
    scheduleExtractionKick('a');
    scheduleExtractionKick('b');
    const [first, second] = illustration.after.mock.calls.map((call) => call[0] as () => Promise<void>);
    const firstDone = first!();
    // Let the first kick pass its imports and start draining before the second begins.
    await new Promise((resolve) => setTimeout(resolve, 1));
    await Promise.all([firstDone, second!()]);
    expect(events).toEqual([
      'extraction:start', 'extraction:end', 'memory:start', 'memory:end',
      'extraction:start', 'extraction:end', 'memory:start', 'memory:end',
    ]);
  });

  it('is a no-op when local workers are disabled', async () => {
    const { scheduleExtractionKick } = await import('@/lib/engine/turns');
    vi.stubEnv('VERCEL', '1');
    try {
      illustration.after.mockImplementation(() => undefined);
      scheduleExtractionKick('s4');
      expect(illustration.after).not.toHaveBeenCalled();
      expect(kick.drain).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('still schedules the drain and cannot throw when after() throws', async () => {
    const { scheduleExtractionKick } = await import('@/lib/engine/turns');
    illustration.after.mockImplementation(() => {
      throw new Error('outside request scope');
    });
    expect(() => scheduleExtractionKick('s3')).not.toThrow();
    await vi.waitFor(() => expect(kick.drain).toHaveBeenCalledTimes(2));
  });

  it('leaves the publish result unchanged when the drain fails', async () => {
    const { createSubmission, generateTurn, lockTurn } = await import('@/lib/engine/turns');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    kick.drain.mockRejectedValue(new Error('drain down'));
    illustration.after.mockImplementation((callback: () => Promise<void>) => {
      void callback();
    });
    await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await lockTurn(TURN, USER);
    const result = await generateTurn(TURN, USER);
    expect(result.chapterId).toBeTruthy();
    expect(result.prose).toBeTruthy();
    await vi.waitFor(() =>
      expect(error).toHaveBeenCalledWith('post-publish extraction kick failed', expect.anything()),
    );
    error.mockRestore();
  });

  it('never throws and logs when a drain rejects', async () => {
    const { scheduleExtractionKick } = await import('@/lib/engine/turns');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    illustration.after.mockImplementation(() => undefined);
    kick.drain.mockRejectedValue(new Error('boom'));
    expect(() => scheduleExtractionKick('s2')).not.toThrow();
    await expect((illustration.after.mock.calls[0]![0] as () => Promise<void>)()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('post-publish extraction kick failed', expect.objectContaining({ storyId: 's2' }));
    error.mockRestore();
  });
});

describe('retry', () => {
  it('reuses the original submissions and can succeed', async () => {
    const { createSubmission, lockTurn, generateTurn, retryTurn } = await import(
      '@/lib/engine/turns'
    );

    await createSubmission(TURN, USER, { content: 'I parley.', entityId: null });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();

    state.narrationBehavior = 'succeed';
    const result = await retryTurn(TURN, USER);

    expect(result.prose).toBe('A complete chapter.');
    expect(turnRow(TURN)?.status).toBe('published');
    // The submission was never rewritten — same row, same text.
    expect(state.submissions).toHaveLength(1);
    expect(state.submissions[0]?.content).toBe('I parley.');
  });

  it('refuses to retry a turn that is not failed', async () => {
    const { retryTurn } = await import('@/lib/engine/turns');

    await expect(retryTurn(TURN, USER)).rejects.toThrow(/only a failed turn/);
  });
});

describe('membership', () => {
  it('refuses a non-member before any write', async () => {
    const { createSubmission } = await import('@/lib/engine/turns');

    await expect(
      createSubmission(TURN, 'intruder', { content: 'let me in', entityId: null }),
    ).rejects.toThrow(/not found or not accessible/);

    expect(state.submissions).toHaveLength(0);
  });
});

describe('fight-chapter-split', () => {
  const FIGHTER_A = '11111111-1111-4111-8111-111111111111';
  const FIGHTER_B = '22222222-2222-4222-8222-222222222222';
  const FIGHTER_C = '33333333-3333-4333-8333-333333333333';

  beforeEach(() => {
    state.turns.set(TURN, { ...turnRow(TURN), mode: 'action' });
    state.entities.set(FIGHTER_A, { id: FIGHTER_A, controlled_by: USER });
    state.entities.set(FIGHTER_B, { id: FIGHTER_B, controlled_by: USER });
    state.entities.set(FIGHTER_C, { id: FIGHTER_C, controlled_by: USER });
  });

  it('publishes chapter 1 with the marker stripped, then auto-generates and publishes chapter 2 with no new submission', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    // Single submitter fighting an established character (an NPC, say) that
    // never submits anything of its own — still eligible.
    await createSubmission(TURN, USER, { content: 'I strike the bandit captain.', entityId: FIGHTER_A });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'turningPoint';
    const result = await generateTurn(TURN, USER);

    // Chapter 1's persisted prose never contains the marker.
    expect(result.prose).not.toContain('[TURNING_POINT]');
    expect(result.prose).toBe('The blades clash in the rain.');

    const chapter1 = state.chapters.get(result.chapterId);
    expect(chapter1?.continues_chapter_id).toBeNull();

    // A second turn was created and driven to completion automatically —
    // no createSubmission call happened for it in this test.
    const allTurns = [...state.turns.values()];
    expect(allTurns).toHaveLength(2);

    const continuation = allTurns.find((t) => t.id !== TURN);
    expect(continuation?.status).toBe('published');
    expect(continuation?.continues_chapter_id).toBe(result.chapterId);

    // The continuation's chapter records the back-link.
    const chapter2 = [...state.chapters.values()].find((c) => c.turn_id === continuation?.id);
    expect(chapter2?.continues_chapter_id).toBe(result.chapterId);
  });

  it('copies submissions forward onto the continuation turn without re-invoking createSubmission', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I strike the bandit captain.', entityId: FIGHTER_A });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'turningPoint';
    await generateTurn(TURN, USER);

    const continuationTurn = [...state.turns.values()].find((t) => t.id !== TURN);
    const copiedSubmissions = state.submissions.filter((s) => s.turn_id === continuationTurn?.id);

    expect(copiedSubmissions).toHaveLength(1);
    expect(copiedSubmissions[0]?.content).toBe('I strike the bandit captain.');
    // The copy is a new row distinct from the original, not the same row moved.
    expect(state.submissions.filter((s) => s.turn_id === TURN)).toHaveLength(1);
  });

  it('never lets a continuation split again, even if the model emits the marker anyway', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I strike the bandit captain.', entityId: FIGHTER_A });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'turningPointThenResolve';
    await generateTurn(TURN, USER);

    const continuationTurn = [...state.turns.values()].find((t) => t.id !== TURN);
    expect(continuationTurn?.status).toBe('published');

    // Only two chapters total exist — the continuation did not itself split
    // into a third.
    expect(state.chapters.size).toBe(2);

    const chapter2 = [...state.chapters.values()].find((c) => c.turn_id === continuationTurn?.id);
    expect(chapter2?.prose).not.toContain('[TURNING_POINT]');
  });

  it('two or more distinct submitting entities never trigger a split, regardless of what the model emits', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I strike.', entityId: FIGHTER_A });
    await createSubmission(TURN, USER, { content: 'I parry.', entityId: FIGHTER_B });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'turningPoint';
    const result = await generateTurn(TURN, USER);

    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.chapters.size).toBe(1);
    // The mock always appends the marker in 'turningPoint' mode regardless
    // of eligibility — generateTurn must still strip it since a 2-submitter
    // turn's prompt never offered the option.
    expect(result.prose).not.toContain('[TURNING_POINT]');
  });

  it('three or more distinct submitting entities never trigger a split', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I strike.', entityId: FIGHTER_A });
    await createSubmission(TURN, USER, { content: 'I parry.', entityId: FIGHTER_B });
    await createSubmission(TURN, USER, { content: 'I flank.', entityId: FIGHTER_C });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'turningPoint';
    const result = await generateTurn(TURN, USER);

    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.chapters.size).toBe(1);
    expect(result.prose).not.toContain('[TURNING_POINT]');
  });

  it("a continuation turn's own generation failure does not affect chapter 1", async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    await createSubmission(TURN, USER, { content: 'I strike the bandit captain.', entityId: FIGHTER_A });
    await lockTurn(TURN, USER);

    state.continueFightBehavior = 'notFound';
    state.narrationBehavior = 'turningPoint';

    const result = await generateTurn(TURN, USER);

    // generateTurn's own return value reflects only chapter 1 — the
    // continuation's failure never propagates into this call's result.
    expect(result.prose).toBe('The blades clash in the rain.');
    expect(turnRow(TURN)?.status).toBe('published');
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      'fight continuation failed',
      expect.objectContaining({ chapterId: result.chapterId }),
    );

    consoleErrorSpy.mockRestore();
  });

  it('a submission with no entity tag at all is still eligible (freeform action against any established character)', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('@/lib/engine/turns');

    await createSubmission(TURN, USER, { content: 'I strike the bandit captain.', entityId: null });
    await lockTurn(TURN, USER);

    state.narrationBehavior = 'turningPoint';
    const result = await generateTurn(TURN, USER);

    expect(result.prose).not.toContain('[TURNING_POINT]');
    expect(state.chapters.size).toBe(2);
  });
});


it('loads private context through the trusted generation path even when a player triggers publication', async () => {
  const { createSubmission, generateTurn, lockTurn } = await import('./turns');
  state.pinned = true;
  await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
  await lockTurn(TURN, USER);
  state.members.set(`${STORY}:${USER}`, 'player');
  const result = await generateTurn(TURN, USER);
  expect(state.modelPrompts.find((call) => call.role === 'narrator')?.userPrompt).toContain('Secret canon.');
  const validatorPrompts = state.modelPrompts.filter((call) => call.role === 'validator').map((call) => call.userPrompt ?? '');
  expect(validatorPrompts).toHaveLength(2);
  expect(validatorPrompts[0]).not.toContain('Secret');
  expect(validatorPrompts[1]).toContain('Secret check.');
  expect(validatorPrompts[1]).toContain('Secret canon.');
  const report = state.chapters.get(result.chapterId)?.validation_report;
  expect(JSON.stringify(report)).not.toMatch(/Secret|secret-entity/);
  expect(JSON.stringify(report)).toContain('A GM-only rule flagged this chapter.');
  expect(JSON.stringify(state.lastPrivateFlags)).toContain('Secret violation.');
});

it('a story pinned to an older universe version resolves that version with the base fields merged (task 1.3)', async () => {
  const { createSubmission, generateTurn, lockTurn } = await import('./turns');
  state.pinned = true;
  state.pinnedVersion = 1;
  state.versionSchemas = {
    1: { entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'rank', type: 'string' }] } } },
    2: { entity_types: { hero: { label: 'Hero', character_like: true, fields: [{ key: 'rank', type: 'string' }, { key: 'newer', type: 'string' }] } } },
  };
  await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
  await lockTurn(TURN, USER);
  await generateTurn(TURN, USER);
  expect(state.loadedVersions.length).toBeGreaterThan(0);
  for (const loaded of state.loadedVersions) {
    expect(loaded.version).toBe(1);
    expect(loaded.keys).toEqual(['rank', 'description', 'appearance', 'personality', 'attitudes', 'ambitions', 'backstory', 'notes']);
  }
});

it('fails generation explicitly if private rules cannot be loaded', async () => {
  const { createSubmission, generateTurn, lockTurn } = await import('./turns');
  state.pinned = true;
  state.privateReadError = true;
  await createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
  await lockTurn(TURN, USER);
  await expect(generateTurn(TURN, USER)).rejects.toThrow('private read unavailable');
  expect(state.chapters.size).toBe(0);
});

describe('recorded moderation safety', () => {
  async function submit() {
    const { createSubmission } = await import('./turns');
    await createSubmission(TURN, USER, { content: 'I search.', entityId: null, proposal: 'Find the hidden door.' });
    return structuredClone(state.submissions);
  }

  function noDownstream() {
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.modelPrompts.filter((p) => ['narrator', 'validator'].includes(p.role))).toEqual([]);
    expect(state.chapters.size).toBe(0);
  }

  it.each(['pass', 'flag', 'parse'] as const)('Pass or flag: %s completion authorizes generation', async (behavior) => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.moderationBehavior = behavior;
    await lockTurn(TURN, USER);
    expect(turnRow(TURN)?.moderation_status).toBe(behavior === 'pass' ? 'pass' : 'flag');
    expect(turnRow(TURN)?.moderation_input_hash).toBe(submissionFingerprint(TURN));
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.submissions).toEqual(originals);
  });

  it('Block reopens: committed block stops every downstream effect', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.moderationBehavior = 'block';
    await expect(lockTurn(TURN, USER)).rejects.toThrow(/blocked by moderation/);
    expect(turnRow(TURN)?.status).toBe('open');
    expect(turnRow(TURN)?.moderation_status).toBe('block');
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/Invalid turn transition/);
    noDownstream();
    expect(state.submissions).toEqual(originals);
  });

  it('Transport failure: lock error then generateTurn never calls Gatekeeper or narrator', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.moderationBehavior = 'transport';
    await expect(lockTurn(TURN, USER)).rejects.toThrow('Moderation could not complete; retry this turn.');
    expect(turnRow(TURN)).toMatchObject({ status: 'failed', failure_reason: 'moderation_pending', moderation_status: null });
    await expect(generateTurn(TURN, USER)).rejects.toThrow('Moderation could not complete; retry this turn.');
    noDownstream();
    expect(state.submissions).toEqual(originals);
    expect(JSON.stringify(turnRow(TURN))).not.toContain('provider secret');
    state.moderationBehavior = 'pass';
    await generateTurn(TURN, USER);
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.submissions).toEqual(originals);
  });

  it('Existing stuck lock: refuses missing proof, recovers to failed, then moderates on retry', async () => {
    const { generateTurn } = await import('./turns');
    const originals = await submit();
    state.turns.set(TURN, { ...turnRow(TURN), status: 'locked' });
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/moderation_pending/);
    expect(turnRow(TURN)).toMatchObject({ status: 'failed', failure_reason: 'moderation_pending' });
    expect(state.modelPrompts).toEqual([]);
    noDownstream();
    await generateTurn(TURN, USER);
    expect(state.modelPrompts[0]?.role).toBe('moderator');
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.submissions).toEqual(originals);
  });

  it('Failed retry has no outcome: remains retryable while moderation cannot be claimed', async () => {
    const { generateTurn } = await import('./turns');
    const originals = await submit();
    state.turns.set(TURN, { ...turnRow(TURN), status: 'failed' });
    state.moderationBusy = true;
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/moderation_pending/);
    expect(turnRow(TURN)?.status).toBe('failed');
    expect(state.submissions).toEqual(originals);
    expect(state.modelPrompts).toEqual([]);
    noDownstream();
  });

  it('Concurrent recovery: stale moderator completion cannot authorize narration or clear a newer claim', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.staleCompletion = true;
    await expect(lockTurn(TURN, USER)).rejects.toThrow(/could not complete/);
    expect(turnRow(TURN)).toMatchObject({ status: 'failed', moderation_status: null, moderation_claim: 'newer-claim' });
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/moderation_pending/);
    noDownstream();
    expect(state.submissions).toEqual(originals);
  });

  it('completion persistence failure never falls back to an unverified lock', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.completionFails = true;
    await expect(lockTurn(TURN, USER)).rejects.toThrow(/could not complete/);
    expect(turnRow(TURN)).toMatchObject({ status: 'failed', moderation_status: null });
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/could not complete/);
    noDownstream();
    expect(state.submissions).toEqual(originals);
  });

  it('a completed outcome for different frozen content cannot claim generation', async () => {
    const { generateTurn } = await import('./turns');
    const originals = await submit();
    state.turns.set(TURN, { ...turnRow(TURN), status: 'locked', moderation_status: 'pass', moderation_input_hash: 'different content' });
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/moderation_pending/);
    noDownstream();
    expect(state.submissions).toEqual(originals);
  });

  it('No private reason: GM-only rule and canon sentinels never enter moderator inputs or public diagnostics', async () => {
    const { lockTurn } = await import('./turns');
    state.pinned = true; // Private storage contains Secret check. / Secret canon.
    await submit();
    state.moderationBehavior = 'parse';
    await lockTurn(TURN, USER);
    expect(state.modelPrompts).toHaveLength(1);
    expect(state.modelPrompts[0]?.role).toBe('moderator');
    expect(state.modelPrompts[0]?.userPrompt).not.toMatch(/Secret check\.|Secret canon\./);
    expect(turnRow(TURN)?.moderation_reason).not.toMatch(/Secret|provider secret/);
    expect(turnRow(TURN)?.failure_reason).toBeNull();
  });

  it('Unchanged continuation: inherits same-story outcome without another moderator call', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.turns.set(TURN, { ...turnRow(TURN), mode: 'action' });
    await lockTurn(TURN, USER);
    state.narrationBehavior = 'turningPoint';
    await generateTurn(TURN, USER);
    const child = [...state.turns.values()].find((t) => t.id !== TURN)!;
    expect(child).toMatchObject({ status: 'published', moderation_source_turn_id: TURN, story_id: STORY, moderation_status: 'pass' });
    expect(child.moderation_input_hash).toBe(turnRow(TURN)?.moderation_input_hash);
    expect(state.modelPrompts.filter((p) => p.role === 'moderator')).toHaveLength(1);
    expect(state.submissions.filter((s) => s.turn_id === TURN)).toEqual(originals);
  });

  it.each(['missing', 'mismatch'] as const)('Missing parent proof: %s proof leaves child pending and parent published', async (proof) => {
    const { lockTurn, generateTurn } = await import('./turns');
    const originals = await submit();
    state.turns.set(TURN, { ...turnRow(TURN), mode: 'action' });
    await lockTurn(TURN, USER);
    state.continuationProof = proof;
    state.narrationBehavior = 'turningPoint';
    const result = await generateTurn(TURN, USER);
    expect(state.chapters.get(result.chapterId)?.prose).toBe('The blades clash in the rain.');
    expect(turnRow(TURN)?.status).toBe('published');
    const child = [...state.turns.values()].find((t) => t.id !== TURN)!;
    expect(child).toMatchObject({ status: 'failed', failure_reason: 'moderation_pending' });
    expect(state.modelPrompts.filter((p) => p.role === 'narrator')).toHaveLength(1);
    expect(state.modelPrompts.filter((p) => p.role === 'moderator')).toHaveLength(1);
    expect(state.submissions.filter((s) => s.turn_id === TURN)).toEqual(originals);
    const copied = structuredClone(state.submissions);
    state.moderationBehavior = 'transport';
    await expect(generateTurn(child.id as string, USER)).rejects.toThrow(/could not complete/);
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.submissions).toEqual(copied);
  });
});

describe('application moderation recovery entry points', () => {
  async function stalledTurn(claim: 'legacy' | 'expired' | 'live') {
    const { createSubmission } = await import('./turns');
    await createSubmission(TURN, USER, { content: 'I search.', entityId: null, proposal: 'Find the door.' });
    state.turns.set(TURN, { ...turnRow(TURN), status: 'locked', moderation_status: null,
      moderation_claim: claim === 'legacy' ? null : 'abandoned-claim',
      moderation_claim_until: claim === 'legacy' ? null : new Date(Date.now() + (claim === 'live' ? 60_000 : -60_000)).toISOString(),
    });
    return structuredClone(state.submissions);
  }

  async function route(mode: 'lock' | 'retry') {
    const { POST } = await import('@/app/stories/[storyId]/turns/[turnId]/generate/route');
    const request = new Request('http://localhost/stories/story-1/turns/turn-1/generate', {
      method: 'POST', body: JSON.stringify({ mode }), headers: { 'Content-Type': 'application/json' },
    }) as NextRequest;
    const response = await POST(request, { params: Promise.resolve({ storyId: STORY, turnId: TURN }) });
    return response.text();
  }

  it.each(['legacy', 'expired'] as const)('recover action makes a %s locked turn pending; route retry moderates and publishes', async (claim) => {
    const originals = await stalledTurn(claim);
    const { recoverStaleGenerationAction } = await import('@/app/stories/[storyId]/actions');
    expect(await recoverStaleGenerationAction(STORY, TURN)).toEqual({ status: 'idle' });
    expect(turnRow(TURN)).toMatchObject({ status: 'failed', failure_reason: 'moderation_pending', moderation_claim: null });
    expect(state.modelPrompts).toEqual([]);
    expect(await route('retry')).toContain('"type":"done"');
    expect(state.modelPrompts[0]?.role).toBe('moderator');
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.submissions).toEqual(originals);
  });

  it.each([
    ['lock', 'legacy'], ['lock', 'expired'], ['retry', 'legacy'], ['retry', 'expired'],
  ] as const)('%s route recovers %s locked inputs through recovery RPC before retrying', async (mode, claim) => {
    const originals = await stalledTurn(claim);
    expect(await route(mode)).toContain('"type":"done"');
    const calls = state.writes.map((w) => w.table);
    const recovery = calls.indexOf('rpc:recover_turn_moderation');
    const moderation = calls.indexOf('rpc:begin_turn_moderation');
    expect(recovery).toBeGreaterThanOrEqual(0);
    expect(moderation).toBeGreaterThan(recovery);
    expect(state.modelPrompts[0]?.role).toBe('moderator');
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.submissions).toEqual(originals);
  });

  it.each(['lock', 'retry'] as const)('%s route preserves a live moderation claim and reports still in progress', async (mode) => {
    const originals = await stalledTurn('live');
    const before = structuredClone(turnRow(TURN));
    expect(await route(mode)).toContain('moderation is still in progress');
    expect(turnRow(TURN)).toEqual(before);
    expect(state.modelPrompts).toEqual([]);
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.submissions).toEqual(originals);
  });

  it('recover action preserves a live moderation claim and reports still in progress', async () => {
    await stalledTurn('live');
    const before = structuredClone(turnRow(TURN));
    const { recoverStaleGenerationAction } = await import('@/app/stories/[storyId]/actions');
    expect(await recoverStaleGenerationAction(STORY, TURN)).toMatchObject({ status: 'error', message: expect.stringContaining('moderation is still in progress') });
    expect(turnRow(TURN)).toEqual(before);
    expect(state.modelPrompts).toEqual([]);
  });

  it('retry route preserves a live moderation claim on an already failed turn', async () => {
    const originals = await stalledTurn('live');
    state.turns.set(TURN, { ...turnRow(TURN), status: 'failed' });
    const before = structuredClone(turnRow(TURN));
    expect(await route('retry')).toContain('moderation is still in progress');
    expect(turnRow(TURN)).toEqual(before);
    expect(state.modelPrompts).toEqual([]);
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.submissions).toEqual(originals);
  });

  it.each(['generating', 'validating'] as const)('recover action still recovers stale %s and protects a healthy request', async (status) => {
    const { recoverStaleGenerationAction } = await import('@/app/stories/[storyId]/actions');
    state.turns.set(TURN, { ...turnRow(TURN), status, updated_at: new Date().toISOString() });
    expect(await recoverStaleGenerationAction(STORY, TURN)).toMatchObject({ status: 'error', message: expect.stringContaining('timeout window') });
    expect(turnRow(TURN)?.status).toBe(status);
    state.turns.set(TURN, { ...turnRow(TURN), updated_at: new Date(Date.now() - 60_000).toISOString() });
    expect(await recoverStaleGenerationAction(STORY, TURN)).toEqual({ status: 'idle' });
    expect(turnRow(TURN)?.status).toBe('failed');
  });
});

describe('attribution maintenance preserves moderated intent', () => {
  const ENTITY = '11111111-1111-4111-8111-111111111111';
  const AUTHOR = 'gm-author';
  const CONTENT = 'I inspect the engraved copper door without forcing its hinges.';

  function moderationFields() {
    return Object.fromEntries(Object.entries(turnRow(TURN)!).filter(([key]) => key.startsWith('moderation_')));
  }

  async function submit(takeAsFact: boolean) {
    const { createSubmission, lockTurn } = await import('./turns');
    state.members.set(`${STORY}:${AUTHOR}`, 'gm');
    state.entities.set(ENTITY, { id: ENTITY, controlled_by: AUTHOR });
    await createSubmission(TURN, AUTHOR, { content: CONTENT, proposal: CONTENT, entityId: ENTITY, takeAsFact });
    await lockTurn(TURN, USER);
  }

  it.each(['afterClaim', 'afterContext'] as const)('real engine publishes unchanged intent when attribution detaches %s', async (timing) => {
    const { generateTurn } = await import('./turns');
    await submit(false);
    const proof = moderationFields();
    const intent = state.submissions.map((s) => [s.content, s.proposals, s.take_as_fact]);
    state.maintenanceTiming = timing;
    const result = await generateTurn(TURN, USER);
    expect(state.auditAuthorDeleted).toBe(true);
    expect(turnRow(TURN)?.status).toBe('published');
    expect(state.chapters.get(result.chapterId)?.prose).toBe('A complete chapter.');
    expect(state.submissions[0]).toMatchObject({ user_id: null, entity_id: null });
    expect(state.submissions.map((s) => [s.content, s.proposals, s.take_as_fact])).toEqual(intent);
    expect(moderationFields()).toEqual(proof);
    expect(turnRow(TURN)?.moderation_input_hash).toBe(submissionFingerprint(TURN));
    const moderator = state.modelPrompts.filter((p) => p.role === 'moderator');
    const narrator = state.modelPrompts.filter((p) => p.role === 'narrator');
    expect(moderator).toHaveLength(1);
    expect(narrator).toHaveLength(1);
    expect(moderator[0]?.userPrompt).toContain(CONTENT);
    expect(narrator[0]?.userPrompt).toContain(CONTENT);
    expect(state.writes.filter((w) => w.table === 'turns')
      .flatMap((w) => Object.keys(w.values ?? {})).filter((key) => key.startsWith('moderation_'))).toEqual([]);
  });

  it.each(['afterClaim', 'afterContext'] as const)('a take_as_fact author detached %s gets Gatekeeper adjudication', async (timing) => {
    const { generateTurn } = await import('./turns');
    await submit(true);
    state.maintenanceFields = 'author';
    state.maintenanceTiming = timing;
    const proof = moderationFields();
    const result = await generateTurn(TURN, USER);
    expect(state.submissions[0]).toMatchObject({ user_id: null, entity_id: ENTITY, take_as_fact: true });
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.writes.filter((w) => w.table === 'canon_exceptions' && w.op === 'insert'))
      .toHaveLength(timing === 'afterContext' ? 1 : 0);
    expect(state.modelPrompts.find((p) => p.role === 'narrator')?.systemPrompt).not.toContain('taken as an established fact');
    expect(moderationFields()).toEqual(proof);
    expect(state.chapters.get(result.chapterId)?.prose).toBe('A complete chapter.');
  });

  it('an existing take_as_fact author still bypasses once with its successful audit', async () => {
    const { generateTurn } = await import('./turns');
    await submit(true);
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.writes.filter((w) => w.table === 'canon_exceptions' && w.op === 'insert')).toHaveLength(1);
    expect(state.modelPrompts.find((p) => p.role === 'narrator')?.systemPrompt).toContain('taken as an established fact');
    expect(turnRow(TURN)?.status).toBe('published');
  });
});

describe('durable Gatekeeper rulings in generation', () => {
  function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((release) => { resolve = release; });
    return { promise, resolve };
  }

  async function twoActions() {
    const engine = await import('./turns');
    for (let i = 0; i < 2; i++) {
      await engine.createSubmission(TURN, USER, { content: `Action ${i}`, entityId: null, proposal: `Proposal ${i}` });
    }
    await engine.lockTurn(TURN, USER);
    return engine;
  }

  it('waits for a deferred sibling ruling before failing, then retries only the failed action', async () => {
    const { generateTurn } = await twoActions();
    const sibling = deferred();
    const transportError = new Error('ordinary transport failure');
    state.gatekeeperHook = async (attempt) => {
      if (attempt === 1) throw transportError;
      await sibling.promise;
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
      expect(state.rulings).toHaveLength(0);
    } finally {
      sibling.resolve();
      await outcome;
    }
    expect(await outcome).toBe(transportError);
    expect(turnRow(TURN)?.status).toBe('failed');
    expect(state.rulings).toHaveLength(1);
    expect(state.rulings[0]?.submission_id).toBe(state.submissions[1]!.id);
    state.gatekeeperHook = null;
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(3);
    expect(state.rulings).toHaveLength(2);
    expect(state.proposals).toHaveLength(2);
    expect(turnRow(TURN)?.status).toBe('published');
  });

  it('throws the original first-submission error after both failures settle, regardless of rejection order', async () => {
    const { generateTurn } = await twoActions();
    const first = deferred();
    const firstError = new TypeError('first submission failed later');
    const secondError = new RangeError('second submission failed first');
    state.gatekeeperHook = async (attempt) => {
      if (attempt === 1) { await first.promise; throw firstError; }
      throw secondError;
    };
    const outcome = generateTurn(TURN, USER).catch((error: unknown) => error);
    try {
      await vi.waitFor(() => expect(state.gatekeeperCalls).toBe(2));
      expect(turnRow(TURN)?.status).toBe('generating');
    } finally {
      first.resolve();
      await outcome;
    }
    expect(await outcome).toBe(firstError);
    expect(await outcome).toBeInstanceOf(TypeError);
    expect(state.rulings).toHaveLength(0);
    expect(turnRow(TURN)?.status).toBe('failed');
  });

  it('waits for an admitted take_as_fact audit before exposing a sibling failure', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('./turns');
    const entityId = '11111111-1111-4111-8111-111111111111';
    state.entities.set(entityId, { id: entityId, controlled_by: USER });
    await createSubmission(TURN, USER, { content: 'Try.', entityId: null, proposal: 'Try.' });
    await createSubmission(TURN, USER, { content: 'Fact.', proposal: 'Fact.', entityId, takeAsFact: true });
    await lockTurn(TURN, USER);
    const audit = deferred();
    state.bypassAuditPending = audit.promise;
    state.gatekeeperBehavior = 'transport';
    const outcome = generateTurn(TURN, USER).catch((error: unknown) => error);
    try {
      await vi.waitFor(() => {
        expect(state.gatekeeperCalls).toBe(1);
        expect(state.writes.some((w) => w.table === 'canon_exceptions')).toBe(true);
      });
      expect(turnRow(TURN)?.status).toBe('generating');
      expect(state.bypassAudits).toHaveLength(0);
    } finally {
      audit.resolve();
      await outcome;
    }
    expect(await outcome).toBeInstanceOf(Error);
    expect(state.bypassAudits).toHaveLength(1);
    expect(turnRow(TURN)?.status).toBe('failed');
  });

  async function failedGeneration(count = 1) {
    const { createSubmission, lockTurn, generateTurn } = await import('./turns');
    for (let i = 0; i < count; i++) {
      await createSubmission(TURN, USER, { content: `Action ${i}`, entityId: null, proposal: `Proposal ${i}` });
    }
    await lockTurn(TURN, USER);
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    expect(turnRow(TURN)?.status).toBe('failed');
    return { generateTurn };
  }

  function rulingLines(index: number) {
    return state.modelPrompts.filter((p) => p.role === 'narrator')[index]?.systemPrompt
      ?.split('\n').filter((line) => line.includes('proposed:') || line.includes('taken as an established fact'));
  }

  it('retries failed generation with identical narrator ruling lines, no second Gatekeeper call or public row', async () => {
    const { generateTurn } = await failedGeneration(2);
    const firstLines = rulingLines(0);
    expect(firstLines).toHaveLength(2);
    const proposals = structuredClone(state.proposals);
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(rulingLines(1)).toEqual(firstLines);
    expect(state.gatekeeperCalls).toBe(2);
    expect(state.proposals).toEqual(proposals);
    expect(state.rulings).toHaveLength(2);
  });

  it('re-rules only an edited failed-turn submission', async () => {
    const { generateTurn } = await failedGeneration(2);
    const { updateSubmission } = await import('./turns');
    await updateSubmission(state.submissions[0]!.id as string, USER, { content: 'Action 0', entityId: null, proposal: 'Edited proposal.' });
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(3);
    expect(state.rulings.map((r) => r.adjudication_revision)).toEqual([1, 1, 2]);
    expect(rulingLines(1)?.join('\n')).toContain('Edited proposal.');
  });

  it('reuses a saved FALLBACK through the actual generation retry', async () => {
    state.gatekeeperBehavior = 'fallback';
    const { generateTurn } = await failedGeneration();
    state.gatekeeperBehavior = 'model';
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.proposals).toHaveLength(1);
    expect(rulingLines(1)?.join('\n')).toContain('FALLBACK');
    expect(rulingLines(1)).toEqual(rulingLines(0));
  });

  it('persists suppressed actions once without a model call', async () => {
    state.exceptions = [{ rule_id: 'gatekeeper.proposal', entity_id: null, capability_id: null }];
    const { generateTurn } = await failedGeneration();
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.rulings).toHaveLength(1);
    expect(state.rulings[0]?.source).toBe('suppressed');
    expect(state.proposals).toHaveLength(1);
    expect(rulingLines(1)).toEqual(rulingLines(0));
  });

  it('repairs a missing projection on generation retry without a call', async () => {
    const { generateTurn } = await failedGeneration();
    state.proposals = [];
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.proposals).toHaveLength(1);
    expect(rulingLines(1)).toEqual(rulingLines(0));
  });

  it('keeps private rulings in narrator lines and fixed text in public proposals', async () => {
    state.pinned = true;
    const { generateTurn } = await failedGeneration();
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(rulingLines(1)?.join('\n')).toContain('Keep the secret bounded. Limits: Only once.');
    expect(state.proposals[0]).toMatchObject({ reasoning: 'A GM-only rule was considered in this ruling.', imposed_limits: null, suggested_alternative: null, narrative_cost: null });
    expect(state.gatekeeperCalls).toBe(1);
  });

  it('a transport failure saves nothing, preserves submissions and leaves a retryable failed turn', async () => {
    state.gatekeeperBehavior = 'transport';
    const { generateTurn } = await failedGeneration();
    expect(state.rulings).toEqual([]);
    expect(state.proposals).toEqual([]);
    expect(state.modelPrompts.some((p) => p.role === 'narrator')).toBe(false);
    const original = structuredClone(state.submissions);
    state.gatekeeperBehavior = 'model';
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.submissions).toEqual(original);
    expect(turnRow(TURN)?.status).toBe('published');
  });

  it('take_as_fact retains only its existing canon exception audit on retry', async () => {
    const { createSubmission, lockTurn, generateTurn } = await import('./turns');
    const entityId = '11111111-1111-4111-8111-111111111111';
    state.entities.set(entityId, { id: entityId, controlled_by: USER });
    await createSubmission(TURN, USER, { content: 'Fact.', proposal: 'An established fact.', entityId, takeAsFact: true });
    await lockTurn(TURN, USER);
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.rulings).toEqual([]);
    expect(state.proposals).toEqual([]);
    expect(state.gatekeeperCalls).toBe(0);
    expect(rulingLines(1)?.join('\n')).toContain('taken as an established fact');
    expect(state.bypassAudits).toHaveLength(1);
    expect(state.bypassAudits[0]).toMatchObject({ rule_id: 'take_as_fact', submission_id: state.submissions[0]!.id });
  });
});


describe('generation with optional Gatekeeper batching', () => {
  async function setup(count: number) {
    state.storyModelConfig = { passes: { gatekeeper: 'batch' } };
    const engine = await import('./turns');
    for (let i = 0; i < count; i++) {
      await engine.createSubmission(TURN, USER, { content: `Action ${i}`, entityId: null, proposal: `Proposal ${i}` });
    }
    // Empty turns still need content to lock.
    if (count === 0) await engine.createSubmission(TURN, USER, { content: 'I wait.', entityId: null });
    await engine.lockTurn(TURN, USER);
    return engine;
  }
  const lines = () => state.modelPrompts.filter((p) => p.role === 'narrator').at(-1)?.systemPrompt
    ?.split('\n').filter((line) => line.includes('proposed:') || line.includes('taken as an established fact')) ?? [];

  it.each([[0, 0], [1, 1], [4, 1], [9, 2]])('generates %i actions with %i Gatekeeper calls', async (count, calls) => {
    const { generateTurn } = await setup(count);
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(calls);
    expect(state.gatekeeperUsage).toHaveLength(calls);
    expect(state.rulings).toHaveLength(count);
    expect(state.rulings.every((r) => r.mode === (count === 1 ? 'per_action' : 'batch'))).toBe(true);
    expect(state.modelPrompts.filter((p) => p.role === 'moderator')).toHaveLength(1);
    expect(lines()).toHaveLength(count);
  });

  it.each(['per_action', 'batch'])('reuses saved %s rulings after switching modes', async (mode) => {
    const { generateTurn } = await setup(4);
    state.storyModelConfig = { passes: { gatekeeper: mode } };
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    const first = lines();
    const calls = state.gatekeeperCalls;
    state.storyModelConfig = { passes: { gatekeeper: mode === 'batch' ? 'per_action' : 'batch' } };
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(calls);
    expect(state.rulings).toHaveLength(4);
    expect(state.proposals).toHaveLength(4);
    expect(lines()).toEqual(first);
  });

  it('retries an unchanged batch turn without another Gatekeeper call', async () => {
    const { generateTurn } = await setup(4);
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.proposals).toHaveLength(4);
  });

  it('keeps three independent batch rulings when one sibling action is edited after a failed turn', async () => {
    const { generateTurn, updateSubmission } = await setup(4);
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow('provider exploded mid-stream');
    expect(turnRow(TURN)?.status).toBe('failed');
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.rulings).toHaveLength(4);
    expect(state.rulings.every((row) => row.mode === 'batch')).toBe(true);
    const originals = structuredClone(state.rulings);
    const originalLines = lines();
    const editedId = state.submissions[1]!.id as string;
    await updateSubmission(editedId, USER, { content: 'Action 1', entityId: null, proposal: 'Edited proposal 1.' });

    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(2);
    const retryRequest = state.modelPrompts.filter((p) => p.role === 'gatekeeper').at(-1)!;
    expect(retryRequest.userPrompt).toContain('Edited proposal 1.');
    expect(retryRequest.systemPrompt).not.toContain('Return an actions array');
    for (const original of originals) {
      const revisions = state.rulings.filter((row) => row.submission_id === original.submission_id);
      if (original.submission_id === editedId) {
        expect(revisions).toHaveLength(2);
        expect(revisions[0]).toEqual(original);
        expect(revisions[1]).toMatchObject({ adjudication_revision: 2, mode: 'per_action' });
        expect(revisions[1]!.input_hash).not.toBe(original.input_hash);
      } else {
        expect(revisions).toEqual([original]);
        expect(original.adjudication_revision).toBe(1);
      }
    }
    expect(state.rulings).toHaveLength(5);
    expect(state.proposals).toHaveLength(5);
    for (const index of [0, 2, 3]) expect(lines()[index]).toBe(originalLines[index]);
  });

  it('batches only the other two actions when two of four are already saved', async () => {
    const { generateTurn } = await setup(4);
    state.narrationBehavior = 'throw';
    await expect(generateTurn(TURN, USER)).rejects.toThrow();
    // Simulate a prior generator which committed only the first two actions.
    state.rulings = state.rulings.slice(0, 2);
    state.proposals = state.proposals.filter((p) => state.rulings.some((r) => r.submission_id === p.submission_id));
    state.narrationBehavior = 'succeed';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(2);
    const prompt = state.modelPrompts.filter((p) => p.role === 'gatekeeper').at(-1)!.userPrompt!;
    expect([...prompt.matchAll(/## Submission id/g)]).toHaveLength(2);
    expect(state.rulings).toHaveLength(4);
  });

  it('falls back after exactly two invalid batch attempts, preserving the per-action soft failure', async () => {
    const { generateTurn } = await setup(4);
    state.invalidBatch = true;
    state.gatekeeperBehavior = 'fallback';
    await generateTurn(TURN, USER);
    expect(state.batchAttempts).toBe(2);
    expect(state.gatekeeperCalls).toBe(5);
    expect(state.gatekeeperUsage.filter((u) => u.role === 'gatekeeper')).toHaveLength(6);
    expect(state.rulings.every((r) => r.mode === 'per_action_fallback' && r.source === 'fallback')).toBe(true);
    expect(lines().every((line) => line.includes('FALLBACK'))).toBe(true);
  });

  it('transport fails retryably without fallback or saves, then batches again on retry', async () => {
    const { generateTurn } = await setup(4);
    state.gatekeeperBehavior = 'transport';
    await expect(generateTurn(TURN, USER)).rejects.toThrow('Gatekeeper transport failed');
    expect(turnRow(TURN)?.status).toBe('failed');
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.rulings).toEqual([]);
    state.gatekeeperBehavior = 'model';
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(2);
    expect(state.rulings.every((r) => r.mode === 'batch')).toBe(true);
  });

  it('keeps private projections fixed and full batch rulings in submission order for narration', async () => {
    const { generateTurn } = await setup(4);
    state.pinned = true;
    await generateTurn(TURN, USER);
    expect(state.proposals).toHaveLength(4);
    for (const p of state.proposals) expect(p).toMatchObject({ reasoning: 'A GM-only rule was considered in this ruling.', imposed_limits: null, suggested_alternative: null, narrative_cost: null });
    for (const [index, submission] of state.submissions.entries()) {
      expect(lines()[index]).toContain(`Proposal ${index}`);
      expect(lines()[index]).toContain(`Full ruling for ${submission.id}. Limits: Only once.`);
    }
  });

  it('keeps the loaded mode for every chunk despite a settings change during generation', async () => {
    const { generateTurn } = await setup(9);
    state.gatekeeperHook = async () => { state.storyModelConfig = { passes: { gatekeeper: 'per_action' } }; };
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(2);
    expect(state.rulings.every((r) => r.mode === 'batch')).toBe(true);
  });

  it('handles take-as-fact before batching only remaining actions', async () => {
    const { generateTurn } = await setup(4);
    state.submissions[0]!.take_as_fact = true;
    state.submissions[0]!.entity_id = '11111111-1111-4111-8111-111111111111';
    // Re-lock proof for the authoritative flag, which is part of moderation identity.
    turnRow(TURN)!.status = 'open';
    const { lockTurn } = await import('./turns');
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    expect(state.bypassAudits).toHaveLength(1);
    expect(state.rulings).toHaveLength(3);
    expect(state.gatekeeperCalls).toBe(1);
    expect(lines()[0]).toContain('taken as an established fact');
  });

  it('makes no calls when every action is suppressed', async () => {
    const { generateTurn } = await setup(4);
    state.exceptions = [{ rule_id: 'gatekeeper.proposal', entity_id: null, capability_id: null }];
    await generateTurn(TURN, USER);
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.rulings).toHaveLength(4);
    expect(state.rulings.every((r) => r.source === 'suppressed')).toBe(true);
  });
});


it('falls back for exactly the invalid eight-action chunk and preserves the other batch', async () => {
  const engine = await import('./turns');
  state.storyModelConfig = { passes: { gatekeeper: 'batch' } };
  for (let i = 0; i < 9; i++) await engine.createSubmission(TURN, USER, { content: `Action ${i}`, proposal: `Proposal ${i}`, entityId: null });
  state.invalidBatchSubmission = state.submissions[0]!.id as string;
  await engine.lockTurn(TURN, USER);
  await engine.generateTurn(TURN, USER);
  expect(state.batchAttempts).toBe(3);
  expect(state.gatekeeperCalls).toBe(10);
  expect(state.rulings.filter((r) => r.mode === 'per_action_fallback')).toHaveLength(8);
  expect(state.rulings.filter((r) => r.mode === 'batch')).toHaveLength(1);
  const singlePrompts = state.modelPrompts.filter((p) => p.role === 'gatekeeper' && !p.systemPrompt?.includes('Return an actions array'));
  expect(singlePrompts).toHaveLength(8);
  expect(singlePrompts.every((p) => !p.userPrompt?.includes('Proposal 8'))).toBe(true);
  expect(state.gatekeeperUsage).toHaveLength(11);
});

it('drains a deferred batch sibling before failure, retains its ruling, and batches only unfinished actions on retry', async () => {
  const engine = await import('./turns');
  state.storyModelConfig = { passes: { gatekeeper: 'batch' } };
  for (let i = 0; i < 9; i++) await engine.createSubmission(TURN, USER, { content: `Action ${i}`, proposal: `Proposal ${i}`, entityId: null });
  await engine.lockTurn(TURN, USER);
  let release!: () => void;
  const deferred = new Promise<void>((resolve) => { release = resolve; });
  const original = new Error('first batch transport failure');
  state.gatekeeperHook = async (attempt) => {
    if (attempt === 1) throw original;
    await deferred;
  };
  let settled = false;
  const outcome = engine.generateTurn(TURN, USER).then(() => null, (error: unknown) => error).finally(() => { settled = true; });
  try {
    await vi.waitFor(() => expect(state.gatekeeperCalls).toBe(2));
    expect(settled).toBe(false);
    expect(turnRow(TURN)?.status).toBe('generating');
  } finally { release(); }
  expect(await outcome).toBe(original);
  expect(state.rulings).toHaveLength(1);
  expect(state.rulings[0]?.submission_id).toBe(state.submissions[8]!.id);
  state.gatekeeperHook = null;
  await engine.generateTurn(TURN, USER);
  expect(state.gatekeeperCalls).toBe(3);
  expect(state.rulings).toHaveLength(9);
  expect(state.rulings.every((r) => r.mode === 'batch')).toBe(true);
});

it('makes no Gatekeeper call when all batch-mode actions are authorized facts', async () => {
  const engine = await import('./turns');
  state.storyModelConfig = { passes: { gatekeeper: 'batch' } };
  const entityId = '11111111-1111-4111-8111-111111111111';
  state.entities.set(entityId, { id: entityId, controlled_by: USER });
  for (let i = 0; i < 4; i++) await engine.createSubmission(TURN, USER, { content: `Fact ${i}`, proposal: `Fact ${i}`, entityId, takeAsFact: true });
  await engine.lockTurn(TURN, USER);
  await engine.generateTurn(TURN, USER);
  expect(state.gatekeeperCalls).toBe(0);
  expect(state.bypassAudits).toHaveLength(4);
  expect(state.rulings).toEqual([]);
  expect(state.proposals).toEqual([]);
});


describe('creator poll acceptance boundary', () => {
  it.each(['owner', 'gm', 'player', 'spectator', 'service_role'])('refuses poll-origin updates by %s without writing', async (role) => {
    const { updateSubmission } = await import('./turns');
    state.members.set('story-1:poll-actor', role);
    state.submissions.push({ id: 'immutable-poll-action', turn_id: 'turn-1', story_id: 'story-1',
      user_id: 'poll-actor', entity_id: null, content: 'Original.', source_creator_poll_id: 'poll-1' });
    state.writes.length = 0;
    await expect(updateSubmission('immutable-poll-action', 'poll-actor', { content: 'Changed.', entityId: null }))
      .rejects.toThrow('Poll-origin actions are immutable after confirmation.');
    expect(state.writes).toEqual([]);
    expect(state.submissions.find((s) => s.id === 'immutable-poll-action')?.content).toBe('Original.');
  });

  it.each(['success', 'repeat'] as const)('maps %s to the original ordinary submission shape', async (outcome) => {
    const { confirmCreatorPoll } = await import('./turns');
    state.pollConfirmation = { error: null, data: { outcome, submission: {
      id: 'saved', turn_id: 'turn-1', user_id: 'creator', entity_id: 'entity-1',
      content: 'Act.', proposals: { text: 'Act.' }, take_as_fact: false,
    } } };
    await expect(confirmCreatorPoll('poll-1', 'creator', 'entity-1', 'Act.')).resolves.toEqual({ outcome,
      submission: { id: 'saved', turnId: 'turn-1', userId: 'creator', entityId: 'entity-1',
        content: 'Act.', proposal: 'Act.', takeAsFact: false } });
  });

  it.each(['conflict', 'refused_state', 'refused_actor', 'refused_poll', 'invalid_content'])('preserves distinct %s outcome', async (outcome) => {
    const { confirmCreatorPoll } = await import('./turns');
    state.pollConfirmation = { error: null, data: { outcome } };
    await expect(confirmCreatorPoll('poll-1', 'creator', 'entity-1', 'Act.')).resolves.toEqual({ outcome });
  });

  it('reports transport errors and rejects malformed RPC responses', async () => {
    const { confirmCreatorPoll } = await import('./turns');
    state.pollConfirmation = { error: { message: 'DB unavailable' }, data: null };
    await expect(confirmCreatorPoll('p', 'a', 'e', 'Act.')).rejects.toThrow('Failed to confirm creator poll: DB unavailable');
    state.pollConfirmation = { error: null, data: { outcome: 'success', submission: {} } };
    await expect(confirmCreatorPoll('p', 'a', 'e', 'Act.')).rejects.toThrow();
  });
});


describe('option picks in turn generation', () => {
  it.each(['per_action', 'batch'])('resolves picks through %s and preserves submissions and audits', async (mode) => {
    const engine = await import('./turns');
    state.storyModelConfig = { passes: { gatekeeper: mode } };
    const entityId = '11111111-1111-4111-8111-111111111111';
    state.entities.set(entityId, { id: entityId, name: 'Gino', type: 'character', status: 'active', data: {}, controlled_by: USER });
    const chapter = (text: string) => `## Options\n### Gino\n1. ${text}\n2. Hide`;
    state.recentChapterRows = [
      { turn_number: 1, prose: chapter('Old live choice') },
      { turn_number: 5, prose: chapter('Hidden choice'), hidden_at: 'date' },
      { turn_number: 4, prose: chapter('Archived choice'), archived_at: 'date' },
      { turn_number: 3, prose: chapter('Rolled choice'), rolled_back_at: 'date' },
      { turn_number: 2, prose: chapter('Approach the guard') },
    ];
    for (let i = 0; i < 3; i++) state.submissions.push({ id: `pick-${i}`, turn_id: TURN, story_id: STORY, user_id: USER,
      entity_id: entityId, content: '1', proposals: { text: '1' }, take_as_fact: i === 2 });
    const before = structuredClone(state.submissions);
    await engine.lockTurn(TURN, USER);
    await engine.generateTurn(TURN, USER);
    const prompts = state.modelPrompts.filter((p) => p.role === 'gatekeeper').map((p) => p.userPrompt ?? '');
    expect(prompts).toHaveLength(mode === 'batch' ? 1 : 2);
    for (const prompt of prompts) {
      expect(prompt).toContain('Option 1 (the player replied "1"): Approach the guard');
      expect(prompt).toContain('Previous options for this character');
      expect(prompt).toContain('1. Approach the guard');
      for (const excluded of ['Old live choice', 'Hidden choice', 'Archived choice', 'Rolled choice']) expect(prompt).not.toContain(excluded);
    }
    const narrator = state.modelPrompts.find((p) => p.role === 'narrator')?.systemPrompt ?? '';
    expect(narrator).toContain('proposed: "Option 1 (the player replied "1"): Approach the guard"');
    expect(state.submissions).toEqual(before);
    expect(engine.buildProposalSubmissions(before as unknown as Parameters<typeof engine.buildProposalSubmissions>[0], new Set([USER])).map((p) => p.proposal)).toEqual(['1', '1', '1']);
    expect(state.bypassAudits).toHaveLength(1);
    expect(state.bypassAudits[0]).toMatchObject({ exception_note: '1' });
  });
});

describe('recent-chapters context excludes non-live chapters', () => {
  it('keeps hidden, archived and rolled-back prose out of the narrator prompt', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    state.entities.set('11111111-1111-4111-8111-111111111111', { id: '11111111-1111-4111-8111-111111111111', controlled_by: USER });
    state.submissions.push({ id: 'live-sub', turn_id: TURN, story_id: STORY, user_id: USER,
      entity_id: '11111111-1111-4111-8111-111111111111', content: 'I wait.', proposals: { text: 'I wait.' },
      take_as_fact: false, source_creator_poll_id: null });
    state.recentChapterRows = [
      { turn_number: 3, prose: 'LIVE-PRIOR-PROSE' },
      { turn_number: 2, prose: 'HIDDEN-PRIOR-PROSE', hidden_at: '2026-01-01' },
      { turn_number: 1, prose: 'ROLLED-PRIOR-PROSE', rolled_back_at: '2026-01-01' },
      { turn_number: 0, prose: 'ARCHIVED-PRIOR-PROSE', archived_at: '2026-01-01' },
    ];
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    const narrator = state.modelPrompts.find((p) => p.role === 'narrator')?.userPrompt ?? '';
    expect(narrator).toContain('LIVE-PRIOR-PROSE');
    expect(narrator).not.toContain('HIDDEN-PRIOR-PROSE');
    expect(narrator).not.toContain('ROLLED-PRIOR-PROSE');
    expect(narrator).not.toContain('ARCHIVED-PRIOR-PROSE');
  });
});

describe('creator poll action generation', () => {
  const pollId = 'poll-origin-sentinel-482';
  const entity = '11111111-1111-4111-8111-111111111111';
  const content = 'I open the ancient gate.';

  function addAction(id: string, text: string, entityId: string, source: string | null) {
    state.entities.set(entityId, { id: entityId, controlled_by: USER });
    state.submissions.push({ id, turn_id: TURN, story_id: STORY, user_id: USER,
      entity_id: entityId, content: text, proposals: { text }, take_as_fact: false,
      source_creator_poll_id: source });
  }

  it('moderates and adjudicates the confirmed action and passes its ruling and action to the narrator', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    addAction('poll-action', content, entity, pollId);
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    expect(state.modelPrompts.find((p) => p.role === 'moderator')?.userPrompt).toContain(content);
    expect(state.modelPrompts.find((p) => p.role === 'gatekeeper')?.userPrompt).toContain(content);
    expect(state.rulings).toHaveLength(1);
    expect(state.rulings[0]).toMatchObject({ submission_id: 'poll-action', entity_id: entity,
      proposal: content, verdict: { verdict: 'allow_with_limits', reasoning: 'Keep the secret bounded.' } });
    const narrator = state.modelPrompts.find((p) => p.role === 'narrator');
    expect(narrator?.userPrompt).toContain(content);
    expect(narrator?.systemPrompt).toContain('Keep the secret bounded.');
  });

  it('makes the same ordered model calls with and without poll provenance', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const initialTurn = structuredClone(turnRow(TURN)!);
    addAction('action', content, entity, null);
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    const ordinaryRoles = state.modelPrompts.map((p) => p.role);
    expect(ordinaryRoles).toContain('moderator');
    expect(ordinaryRoles).toContain('gatekeeper');
    expect(ordinaryRoles).toContain('narrator');
    state.turns.set(TURN, initialTurn);
    state.chapters.clear();
    state.rulings = [];
    state.proposals = [];
    state.modelPrompts = [];
    state.submissions[0]!.source_creator_poll_id = pollId;
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    expect(state.modelPrompts.map((p) => p.role)).toEqual(ordinaryRoles);
  });

  it('adjudicates both characters without sending poll provenance to any model', async () => {
    const { lockTurn, generateTurn } = await import('./turns');
    const ordinary = 'I guard the bridge.';
    addAction('ordinary-action', ordinary, '22222222-2222-4222-8222-222222222222', null);
    addAction('poll-action', content, entity, pollId);
    await lockTurn(TURN, USER);
    await generateTurn(TURN, USER);
    const gatekeeper = state.modelPrompts.filter((p) => p.role === 'gatekeeper');
    expect(gatekeeper).toHaveLength(2);
    expect(gatekeeper.some((p) => p.userPrompt?.includes(ordinary))).toBe(true);
    expect(gatekeeper.some((p) => p.userPrompt?.includes(content))).toBe(true);
    expect(state.rulings.map((r) => r.submission_id)).toEqual(expect.arrayContaining(['ordinary-action', 'poll-action']));
    const narrator = state.modelPrompts.find((p) => p.role === 'narrator');
    expect(narrator?.userPrompt).toContain(ordinary);
    expect(narrator?.userPrompt).toContain(content);
    expect(JSON.stringify(state.modelPrompts)).not.toContain(pollId);
  });

  it('reopens on a moderation block and preserves the immutable poll action', async () => {
    const { lockTurn, generateTurn, updateSubmission } = await import('./turns');
    addAction('poll-action', content, entity, pollId);
    const originals = structuredClone(state.submissions);
    state.moderationBehavior = 'block';
    await expect(lockTurn(TURN, USER)).rejects.toThrow(/blocked by moderation/);
    expect(turnRow(TURN)?.status).toBe('open');
    expect(turnRow(TURN)?.moderation_status).toBe('block');
    await expect(generateTurn(TURN, USER)).rejects.toThrow(/Invalid turn transition/);
    expect(state.gatekeeperCalls).toBe(0);
    expect(state.modelPrompts.filter((p) => ['narrator', 'validator'].includes(p.role))).toEqual([]);
    expect(state.chapters.size).toBe(0);
    await expect(updateSubmission('poll-action', USER, { content: 'Changed.', entityId: entity }))
      .rejects.toThrow('Poll-origin actions are immutable after confirmation.');
    expect(state.submissions).toEqual(originals);
    expect(state.writes.filter((w) => w.table === 'submissions')).toEqual([]);
  });
});


describe('Gatekeeper call counts for a 3-action turn (model-call-reduction 0.3)', () => {
  async function generateThree(gatekeeper: 'batch' | 'per_action') {
    state.storyModelConfig = { passes: { gatekeeper } };
    const engine = await import('./turns');
    for (let i = 0; i < 3; i++) {
      await engine.createSubmission(TURN, USER, { content: `Action ${i}`, entityId: null, proposal: `Proposal ${i}` });
    }
    await engine.lockTurn(TURN, USER);
    await engine.generateTurn(TURN, USER);
  }

  it('makes 1 Gatekeeper call under batch', async () => {
    await generateThree('batch');
    expect(state.gatekeeperCalls).toBe(1);
    expect(state.rulings).toHaveLength(3);
  });

  it('makes 3 Gatekeeper calls under per_action', async () => {
    await generateThree('per_action');
    expect(state.gatekeeperCalls).toBe(3);
    expect(state.rulings).toHaveLength(3);
  });

  it('parses recorded gatekeeper outputs from the bakeoff fixture through the batch schema', async () => {
    const { readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const { gatekeeperBatchSchema } = await import('@/lib/ai/gatekeeper-batch-schema');
    const fixtures = JSON.parse(readFileSync(join(process.cwd(), 'scripts/bakeoff/fixtures/structured.json'), 'utf8')) as
      { id: string; contract: string; expected: Record<string, unknown> }[];
    const recorded = fixtures.filter((f) => f.contract === 'gatekeeper').slice(0, 3);
    expect(recorded).toHaveLength(3);
    const ids = recorded.map((f) => f.id);
    const parsed = gatekeeperBatchSchema(ids).parse({
      actions: recorded.map((f) => ({ submission_id: f.id, ...f.expected })),
    });
    expect(parsed.actions).toHaveLength(3);
  });
});

describe('scheduleAutoIllustration', () => {
  beforeEach(() => {
    illustration.after.mockReset();
    illustration.autoIllustrateChapter.mockReset();
    illustration.autoIllustrateChapter.mockResolvedValue(undefined);
  });

  it('hands the job to after() inside a request', async () => {
    const { scheduleAutoIllustration } = await import('@/lib/engine/turns');
    illustration.after.mockImplementation(() => undefined);
    scheduleAutoIllustration('c1', 's1');
    expect(illustration.after).toHaveBeenCalledTimes(1);
    expect(illustration.autoIllustrateChapter).not.toHaveBeenCalled();
    await (illustration.after.mock.calls[0]![0] as () => Promise<void>)();
    expect(illustration.autoIllustrateChapter).toHaveBeenCalledWith('c1', 's1');
  });

  it('falls back to running detached when after() throws', async () => {
    const { scheduleAutoIllustration } = await import('@/lib/engine/turns');
    illustration.after.mockImplementation(() => { throw new Error('outside request scope'); });
    expect(() => scheduleAutoIllustration('c2', 's2')).not.toThrow();
    await vi.waitFor(() => expect(illustration.autoIllustrateChapter).toHaveBeenCalledWith('c2', 's2'));
  });

  it('never throws, even when the illustration job rejects', async () => {
    const { scheduleAutoIllustration } = await import('@/lib/engine/turns');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    illustration.after.mockImplementation(() => undefined);
    illustration.autoIllustrateChapter.mockRejectedValue(new Error('boom'));
    expect(() => scheduleAutoIllustration('c3', 's3')).not.toThrow();
    await expect((illustration.after.mock.calls[0]![0] as () => Promise<void>)()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('auto chapter illustration failed to start', expect.objectContaining({ chapterId: 'c3' }));
    error.mockRestore();
  });
});
