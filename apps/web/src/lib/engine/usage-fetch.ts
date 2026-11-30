import type { UsageRow } from '@/lib/engine/usage-meter';

/** The database returns at most this many rows per request (config.toml max_rows). */
export const USAGE_PAGE_SIZE = 1000;
/** Most rows the Usage page will load; reaching it shows the partial notice. */
export const USAGE_ROW_CAP = 10000;

export type UsagePageFetcher = (
  from: number,
  to: number,
) => Promise<{ data: UsageRow[]; error: { message: string } | null }>;

export interface FetchedUsage {
  rows: UsageRow[];
  /** True when the cap was reached, so totals may be partial. */
  capped: boolean;
  error: { message: string } | null;
}

/**
 * Pages through rows (newest first, as the fetcher orders them) in
 * `pageSize` slices with inclusive ranges, stopping at a short page or at `cap`.
 */
export async function fetchUsageRows(
  fetchPage: UsagePageFetcher,
  pageSize: number = USAGE_PAGE_SIZE,
  cap: number = USAGE_ROW_CAP,
): Promise<FetchedUsage> {
  const rows: UsageRow[] = [];
  while (rows.length < cap) {
    const from = rows.length;
    const to = Math.min(from + pageSize, cap) - 1;
    const { data, error } = await fetchPage(from, to);
    if (error) return { rows: [], capped: false, error };
    rows.push(...data);
    if (data.length < to - from + 1) break;
  }
  return { rows, capped: rows.length >= cap, error: null };
}
