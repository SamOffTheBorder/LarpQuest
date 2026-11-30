import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({
  role: 'player' as 'owner' | 'gm' | 'player',
  chapterRows: [] as Record<string, unknown>[],
  requestRows: [] as Record<string, unknown>[],
  requestSelects: 0,
  lastPrompt: '',
  getStoryCalls: 0,
  modelCalls: 0,
}));

vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      if (table === 'chapters') {
        // Honours is(col, null) so the live-only filter is a real assertion.
        const nulls: string[] = [];
        const builder = {
          select: () => builder,
          eq: () => builder,
          is: (col: string) => {
            nulls.push(col);
            return builder;
          },
          order: async () => ({
            data: hoisted.chapterRows.filter((row) => nulls.every((col) => (row[col] ?? null) === null)),
            error: null,
          }),
        };
        return builder;
      }
      // world_advisor_requests: list (select/eq/order/limit) and insert.
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        limit: async () => {
          hoisted.requestSelects += 1;
          return { data: hoisted.requestRows, error: null };
        },
        insert: (row: Record<string, unknown>) => ({
          select: () => ({
            single: async () => ({
              data: { id: 'r1', created_at: '2026-01-01', applied_at: null, ...row },
              error: null,
            }),
          }),
        }),
      };
      return builder;
    },
  }),
}));

vi.mock('@/lib/engine/membership', async (importActual) => {
  const actual = await importActual<typeof import('@/lib/engine/membership')>();
  return {
  InsufficientRoleError: actual.InsufficientRoleError,
  assertMember: async () => {},
  requireRole: async (s: string, u: string, allowed: readonly string[]) => {
    if (!allowed.includes(hoisted.role)) throw new actual.InsufficientRoleError(s, u, allowed as never);
  },
  holdsRole: async (_s: string, _u: string, allowed: readonly string[]) => allowed.includes(hoisted.role),
  };
});

vi.mock('@/lib/engine/stories', () => ({
  getStory: async () => (hoisted.getStoryCalls += 1, { title: 'T', modelConfig: {}, universeId: null, universeVersion: null, worldLedger: {} }),
}));
vi.mock('@/lib/engine/entities', () => ({ listEntities: async () => [] }));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: async () => null }));
vi.mock('@/lib/ai/api-key', () => ({ resolveStoryApiKey: async () => ({ key: 'k' }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: () => ({}) }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: () => async () => {} }));
vi.mock('@/lib/ai/gateway', () => ({
  StructuredOutputError: class extends Error {},
  callStructured: async (_d: unknown, args: { userPrompt: string }) => {
    hoisted.modelCalls += 1;
    hoisted.lastPrompt = args.userPrompt;
    return { data: { answer: 'ok', grounding: 'grounded', proposedPatch: [] } };
  },
}));

import { InsufficientRoleError } from '@/lib/engine/membership';
import { askWorldAdvisor, listWorldAdvisorRequests } from '@/lib/engine/world-advisor';

const requestRow = {
  id: 'r1',
  story_id: 's1',
  requester_id: 'u1',
  question: 'q',
  answer: 'quotes HIDDEN-SECRET',
  grounding: 'grounded',
  proposed_patch: [],
  status: 'answered',
  failure_message: null,
  applied_by: null,
  before_ledger: null,
  after_ledger: null,
  created_at: '2026-01-01',
  applied_at: null,
};

beforeEach(() => {
  hoisted.role = 'player';
  hoisted.chapterRows = [];
  hoisted.requestRows = [requestRow];
  hoisted.requestSelects = 0;
  hoisted.lastPrompt = '';
  hoisted.getStoryCalls = 0;
  hoisted.modelCalls = 0;
});

describe('askWorldAdvisor role gate', () => {
  it('refuses a player before getStory or any model call', async () => {
    hoisted.role = 'player';
    await expect(askWorldAdvisor('s1', 'u1', 'what happened?')).rejects.toBeInstanceOf(InsufficientRoleError);
    expect(hoisted.getStoryCalls).toBe(0);
    expect(hoisted.modelCalls).toBe(0);
  });

  it.each(['owner', 'gm'] as const)('lets the %s ask', async (role) => {
    hoisted.role = role;
    const result = await askWorldAdvisor('s1', 'u1', 'what happened?');
    expect(result.answer).toBe('ok');
    expect(hoisted.modelCalls).toBe(1);
  });
});

describe('askWorldAdvisor context', () => {
  it('uses live chapters only and strips GM notes', async () => {
    hoisted.role = 'gm';
    hoisted.chapterRows = [
      { turn_number: 1, prose: 'The hall was quiet.\n\n**GM note on this chapter:** GM-NOTE-SECRET', hidden_at: null, archived_at: null, rolled_back_at: null },
      { turn_number: 2, prose: 'HIDDEN-SECRET', hidden_at: '2026-01-01', archived_at: null, rolled_back_at: null },
      { turn_number: 3, prose: 'ROLLED-BACK-SECRET', hidden_at: null, archived_at: null, rolled_back_at: '2026-01-01' },
      { turn_number: 4, prose: 'ARCHIVED-SECRET', hidden_at: null, archived_at: '2026-01-01', rolled_back_at: null },
    ];
    await askWorldAdvisor('s1', 'u1', 'what happened?');
    expect(hoisted.lastPrompt).toContain('The hall was quiet.');
    expect(hoisted.lastPrompt).not.toContain('GM-NOTE-SECRET');
    expect(hoisted.lastPrompt).not.toContain('HIDDEN-SECRET');
    expect(hoisted.lastPrompt).not.toContain('ROLLED-BACK-SECRET');
    expect(hoisted.lastPrompt).not.toContain('ARCHIVED-SECRET');
  });
});

describe('listWorldAdvisorRequests visibility', () => {
  it('returns nothing to a player and never reads the table', async () => {
    hoisted.role = 'player';
    expect(await listWorldAdvisorRequests('s1', 'u1')).toEqual([]);
    expect(hoisted.requestSelects).toBe(0);
  });

  it.each(['owner', 'gm'] as const)('returns stored answers to the %s', async (role) => {
    hoisted.role = role;
    const rows = await listWorldAdvisorRequests('s1', 'u1');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.answer).toContain('HIDDEN-SECRET');
  });
});
