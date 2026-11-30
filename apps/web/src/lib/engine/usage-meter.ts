import { AGY_PREFIX, CLAUDE_CODE_PREFIX, OLLAMA_PREFIX } from '@/lib/ai/roles';

/**
 * Pure aggregation of `usage_log` rows into per-connection and per-model
 * token totals for the settings Usage page. No I/O, no clock reads other than
 * the `now` argument.
 */

export interface UsageRow {
  model: string;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost_usd: number | string | null;
  succeeded: boolean | null;
  created_at: string;
}

export type UsagePeriod = '24h' | '7d' | '30d' | 'all';

export const USAGE_PERIODS: readonly { id: UsagePeriod; label: string; ms: number | null }[] = [
  { id: '24h', label: 'Last 24 hours', ms: 24 * 3600_000 },
  { id: '7d', label: 'Last 7 days', ms: 7 * 24 * 3600_000 },
  { id: '30d', label: 'Last 30 days', ms: 30 * 24 * 3600_000 },
  { id: 'all', label: 'All time', ms: null },
];

export function isUsagePeriod(value: unknown): value is UsagePeriod {
  return USAGE_PERIODS.some((p) => p.id === value);
}

/** Start of a period as an ISO string, or null for all time. */
export function periodStart(period: UsagePeriod, now: Date): string | null {
  const ms = USAGE_PERIODS.find((p) => p.id === period)?.ms ?? null;
  return ms === null ? null : new Date(now.getTime() - ms).toISOString();
}

export interface Connection {
  id: string;
  label: string;
  /** True where the route is never billed per call, so cost reads $0.00 by design. */
  free: boolean;
  /** False where the route always records 0 tokens, so only calls can be counted. */
  tokensReported: boolean;
}

/**
 * Data table: first matching prefix wins. A model id with a provider
 * namespace and no listed prefix is an OpenRouter slug; anything else is Other.
 */
const PREFIX_CONNECTIONS: readonly { prefix: string; connection: Connection }[] = [
  { prefix: CLAUDE_CODE_PREFIX, connection: { id: 'claude', label: 'Claude subscription bridge', free: true, tokensReported: true } },
  { prefix: AGY_PREFIX, connection: { id: 'agy', label: 'Antigravity (agy) images', free: true, tokensReported: false } },
  { prefix: OLLAMA_PREFIX, connection: { id: 'ollama', label: 'Local Ollama', free: true, tokensReported: true } },
];

export const OPENROUTER_CONNECTION: Connection = { id: 'openrouter', label: 'OpenRouter', free: false, tokensReported: true };
export const OTHER_CONNECTION: Connection = { id: 'other', label: 'Other', free: false, tokensReported: true };

/** Display order; every entry is shown even with zero rows. */
export const ALL_CONNECTIONS: readonly Connection[] = [
  ...PREFIX_CONNECTIONS.map((e) => e.connection),
  OPENROUTER_CONNECTION,
  OTHER_CONNECTION,
];

export function connectionForModel(model: string): Connection {
  const id = model.trim();
  const hit = PREFIX_CONNECTIONS.find((e) => id.startsWith(e.prefix));
  if (hit) return hit.connection;
  if (id.includes('/') && !id.startsWith('/') && !id.endsWith('/')) return OPENROUTER_CONNECTION;
  return OTHER_CONNECTION;
}

export interface UsageTotals {
  calls: number;
  failedCalls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  costUsd: number;
}

export interface ModelUsage extends UsageTotals {
  model: string;
}

export interface ConnectionUsage extends UsageTotals {
  connection: Connection;
  /** Share of all tokens in the period, 0..1 (0 when the period has no tokens). */
  tokenShare: number;
  models: ModelUsage[];
}

export interface UsageMeter {
  period: UsagePeriod;
  totals: UsageTotals;
  connections: ConnectionUsage[];
}

const emptyTotals = (): UsageTotals => ({
  calls: 0, failedCalls: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0, costUsd: 0,
});

function add(target: UsageTotals, row: UsageRow): void {
  const prompt = Number(row.prompt_tokens ?? 0) || 0;
  const completion = Number(row.completion_tokens ?? 0) || 0;
  target.calls += 1;
  // Failed calls that were billed still carry tokens, so they count in totals.
  if (row.succeeded === false) target.failedCalls += 1;
  target.promptTokens += prompt;
  target.completionTokens += completion;
  target.totalTokens += prompt + completion;
  target.costUsd += Number(row.cost_usd ?? 0) || 0;
}

export function aggregateUsage(rows: readonly UsageRow[], period: UsagePeriod, now: Date): UsageMeter {
  // Only a lower bound: created_at is the database clock, and a row slightly
  // ahead of this server's clock must still count.
  const start = periodStart(period, now);
  const startMs = start === null ? null : Date.parse(start);

  const totals = emptyTotals();
  const byConnection = new Map<string, { connection: Connection; totals: UsageTotals; models: Map<string, ModelUsage> }>();
  for (const connection of ALL_CONNECTIONS) {
    byConnection.set(connection.id, { connection, totals: emptyTotals(), models: new Map() });
  }

  for (const row of rows) {
    const at = Date.parse(row.created_at);
    if (Number.isNaN(at) || (startMs !== null && at < startMs)) continue;
    add(totals, row);
    // Group by the trimmed id, the same one used for matching.
    const modelId = row.model.trim();
    const bucket = byConnection.get(connectionForModel(modelId).id)!;
    add(bucket.totals, row);
    let model = bucket.models.get(modelId);
    if (!model) {
      model = { model: modelId, ...emptyTotals() };
      bucket.models.set(modelId, model);
    }
    add(model, row);
  }

  const connections = ALL_CONNECTIONS.map((c): ConnectionUsage => {
    const bucket = byConnection.get(c.id)!;
    return {
      connection: c,
      ...bucket.totals,
      tokenShare: totals.totalTokens === 0 ? 0 : bucket.totals.totalTokens / totals.totalTokens,
      models: [...bucket.models.values()].sort((a, b) => b.totalTokens - a.totalTokens || a.model.localeCompare(b.model)),
    };
  });

  return { period, totals, connections };
}
