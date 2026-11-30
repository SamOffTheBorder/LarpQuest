import { describe, expect, it } from 'vitest';
import { fetchUsageRows, type UsagePageFetcher } from '@/lib/engine/usage-fetch';
import type { UsageRow } from '@/lib/engine/usage-meter';

const mkRow = (i: number): UsageRow => ({
  model: 'm/x', prompt_tokens: 1, completion_tokens: 1, cost_usd: 0, succeeded: true, created_at: String(i),
});

/** A fake table of `total` rows that, like PostgREST, serves inclusive ranges. */
const table = (total: number): { fetcher: UsagePageFetcher; calls: [number, number][] } => {
  const calls: [number, number][] = [];
  return {
    calls,
    fetcher: async (from, to) => {
      calls.push([from, to]);
      const data = Array.from({ length: Math.max(0, Math.min(to + 1, total) - from) }, (_, k) => mkRow(from + k));
      return { data, error: null };
    },
  };
};

describe('fetchUsageRows', () => {
  it('pages in slices and stops on a short page without the notice', async () => {
    const t = table(2500);
    const result = await fetchUsageRows(t.fetcher, 1000, 10000);
    expect(result.rows).toHaveLength(2500);
    expect(result.capped).toBe(false);
    expect(t.calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  it('stops at the cap and reports it, even when more rows exist', async () => {
    const t = table(50000);
    const result = await fetchUsageRows(t.fetcher, 1000, 10000);
    expect(result.rows).toHaveLength(10000);
    expect(result.capped).toBe(true);
    expect(t.calls).toHaveLength(10);
  });

  it('reports the cap when exactly the cap exists', async () => {
    const result = await fetchUsageRows(table(3000).fetcher, 1000, 3000);
    expect(result.rows).toHaveLength(3000);
    expect(result.capped).toBe(true);
  });

  it('returns an empty, uncapped result for no rows', async () => {
    const result = await fetchUsageRows(table(0).fetcher);
    expect(result).toEqual({ rows: [], capped: false, error: null });
  });

  it('returns the error and no partial rows when a page fails', async () => {
    let n = 0;
    const result = await fetchUsageRows(async () =>
      n++ === 0 ? { data: [mkRow(0), ...Array(999).fill(mkRow(1))], error: null } : { data: [], error: { message: 'x' } },
    );
    expect(result.error).toEqual({ message: 'x' });
    expect(result.rows).toEqual([]);
  });
});
