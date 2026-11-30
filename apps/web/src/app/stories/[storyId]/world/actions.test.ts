import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));

const state = vi.hoisted(() => ({
  askError: null as Error | null,
  applyError: null as Error | null,
  askedBy: null as string | null,
  appliedBy: null as string | null,
}));

vi.mock('@/lib/engine/world-advisor', () => ({
  askWorldAdvisor: async (_storyId: string, userId: string) => {
    state.askedBy = userId;
    if (state.askError) throw state.askError;
    return { id: 'request-1', storyId: 'story-1', requesterId: userId, answer: 'answer', grounding: 'grounded', proposedPatch: [], status: 'answered', failureMessage: null, appliedBy: null, beforeLedger: null, afterLedger: null, createdAt: '', appliedAt: null };
  },
  applyWorldAdvisorEdit: async () => {
    state.appliedBy = 'user-1';
    if (state.applyError) throw state.applyError;
    return { id: 'request-1', storyId: 'story-1', requesterId: 'user-1', answer: 'answer', grounding: 'grounded', proposedPatch: [{ op: 'set', key: 'thread', value: 'open' }], status: 'applied', failureMessage: null, appliedBy: 'user-1', beforeLedger: {}, afterLedger: { thread: 'open' }, createdAt: '', appliedAt: '' };
  },
}));

const { askWorldAdvisorAction, applyWorldAdvisorEditAction } = await import('./actions');
const { InsufficientRoleError } = await import('@/lib/engine/membership');

function form(question: string): FormData {
  const data = new FormData();
  data.set('question', question);
  return data;
}

beforeEach(() => {
  state.askError = null;
  state.applyError = null;
  state.askedBy = null;
  state.appliedBy = null;
});

describe('World Advisor actions', () => {
  it('passes the authenticated member to the advisor', async () => {
    const result = await askWorldAdvisorAction('story-1', { status: 'idle' }, form('What remains unresolved?'));
    expect(result.status).toBe('success');
    expect(state.askedBy).toBe('user-1');
  });

  it('returns model failures without applying state', async () => {
    state.askError = new Error('advisor unavailable');
    const result = await askWorldAdvisorAction('story-1', { status: 'idle' }, form('Question'));
    expect(result.status).toBe('error');
    expect(state.appliedBy).toBeNull();
  });

  it('returns an error state, not a throw, when the advisor refuses a player', async () => {
    state.askError = new InsufficientRoleError('story-secret-77', 'user-secret-88', ['owner', 'gm']);
    const result = await askWorldAdvisorAction('story-1', { status: 'idle' }, form('Question'));
    expect(result).toEqual({ status: 'error', message: 'Only the GM can do that.' });
    expect(JSON.stringify(result)).not.toMatch(/secret-77|secret-88|owner/);
  });

  it('applies only through the explicit apply action and reports failures', async () => {
    const applied = await applyWorldAdvisorEditAction('story-1', 'request-1');
    expect(applied.status).toBe('success');
    expect(state.appliedBy).toBe('user-1');

    state.applyError = new Error('not a GM');
    const rejected = await applyWorldAdvisorEditAction('story-1', 'request-1');
    expect(rejected.status).toBe('error');
  });
});
