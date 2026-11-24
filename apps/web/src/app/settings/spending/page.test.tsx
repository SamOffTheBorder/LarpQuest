import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const state = vi.hoisted(() => ({
  usage: [] as { cost_usd: number }[],
  usageError: false,
  usageFilters: [] as unknown[][],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user-1' }) }));
vi.mock('@/app/settings/spending/spend-cap-form', () => ({ SpendCapForm: () => null }));
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  }),
  createServiceRoleClient: () => ({
    from: (table: string) => ({
      select: () => ({
        eq: async (...args: unknown[]) => {
          state.usageFilters.push([table, ...args]);
          return state.usageError
            ? { data: null, error: { message: 'x' } }
            : { data: state.usage, error: null };
        },
      }),
    }),
  }),
}));

const { default: Page } = await import('@/app/settings/spending/page');

beforeEach(() => {
  state.usage = [];
  state.usageError = false;
  state.usageFilters.length = 0;
});

describe('spending page', () => {
  it('sums only the signed-in user rows', async () => {
    state.usage = [{ cost_usd: 1.25 }, { cost_usd: 2 }];
    const html = renderToStaticMarkup(await Page());
    expect(html).toContain('$3.25');
    expect(state.usageFilters).toEqual([['usage_log', 'user_id', 'user-1']]);
  });

  it('shows a failure state, not a false $0.00, when the read fails', async () => {
    state.usageError = true;
    const html = renderToStaticMarkup(await Page());
    expect(html).toContain('Could not load your spending');
    expect(html).not.toContain('$0.00');
  });
});
