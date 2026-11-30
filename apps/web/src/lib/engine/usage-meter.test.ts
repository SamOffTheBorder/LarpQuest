import { describe, expect, it } from 'vitest';
import { aggregateUsage, connectionForModel, periodStart, type UsageRow } from '@/lib/engine/usage-meter';

const now = new Date('2026-11-25T12:00:00Z');
const ago = (hours: number) => new Date(now.getTime() - hours * 3600_000).toISOString();

const row = (model: string, hours: number, over: Partial<UsageRow> = {}): UsageRow => ({
  model, prompt_tokens: 100, completion_tokens: 50, cost_usd: '0.010000', succeeded: true, created_at: ago(hours), ...over,
});

const rows: UsageRow[] = [
  row('claude-code/sonnet@low', 1, { cost_usd: 0 }),
  row('openrouter/free-model:free', 30, { cost_usd: 0 }),
  row('anthropic/claude-x', 24 * 10),
  row('agy/gemini-image', 24 * 40, { cost_usd: 0 }),
  row('mystery', 2, { succeeded: false, prompt_tokens: 20, completion_tokens: 0 }),
];

describe('connectionForModel', () => {
  it('maps prefixes, OpenRouter slugs and unknowns', () => {
    expect(connectionForModel('claude-code/opus').id).toBe('claude');
    expect(connectionForModel('agy/x').id).toBe('agy');
    expect(connectionForModel('ollama/llama3').id).toBe('ollama');
    expect(connectionForModel('meta/llama:free').id).toBe('openrouter');
    expect(connectionForModel('mystery').id).toBe('other');
  });
});

describe('aggregateUsage', () => {
  it('filters by period', () => {
    expect(aggregateUsage(rows, '24h', now).totals.calls).toBe(2);
    expect(aggregateUsage(rows, '7d', now).totals.calls).toBe(3);
    expect(aggregateUsage(rows, '30d', now).totals.calls).toBe(4);
    expect(aggregateUsage(rows, 'all', now).totals.calls).toBe(5);
  });

  it('counts unknown models under Other and failed calls with tokens', () => {
    const other = aggregateUsage(rows, '24h', now).connections.find((c) => c.connection.id === 'other')!;
    expect(other.calls).toBe(1);
    expect(other.failedCalls).toBe(1);
    expect(other.totalTokens).toBe(20);
    expect(other.models[0]?.model).toBe('mystery');
  });

  it('sums tokens, cost and share, and keeps zero-row connections', () => {
    const meter = aggregateUsage(rows, '30d', now);
    expect(meter.totals.totalTokens).toBe(150 * 3 + 20);
    expect(meter.totals.costUsd).toBeCloseTo(0.02);
    const ollama = meter.connections.find((c) => c.connection.id === 'ollama')!;
    expect(ollama.calls).toBe(0);
    expect(ollama.tokenShare).toBe(0);
    expect(ollama.models).toEqual([]);
    expect(meter.connections.reduce((s, c) => s + c.tokenShare, 0)).toBeCloseTo(1);
  });

  it('handles an empty period without dividing by zero', () => {
    const meter = aggregateUsage([], 'all', now);
    expect(meter.totals.totalTokens).toBe(0);
    expect(meter.connections.every((c) => c.tokenShare === 0)).toBe(true);
  });

  it('computes period starts', () => {
    expect(periodStart('all', now)).toBeNull();
    expect(periodStart('24h', now)).toBe(ago(24));
  });

  it('counts rows slightly ahead of the server clock', () => {
    const meter = aggregateUsage([row('m/x', -0.01)], '24h', now);
    expect(meter.totals.calls).toBe(1);
  });

  it('treats null tokens and costs as zero', () => {
    const meter = aggregateUsage(
      [row('m/x', 1, { prompt_tokens: null, completion_tokens: null, cost_usd: null, succeeded: null })],
      '24h',
      now,
    );
    expect(meter.totals).toMatchObject({ calls: 1, failedCalls: 0, totalTokens: 0, costUsd: 0 });
  });

  it('includes a row exactly on the period start and excludes one just before', () => {
    expect(aggregateUsage([row('m/x', 24)], '24h', now).totals.calls).toBe(1);
    expect(aggregateUsage([row('m/x', 24.001)], '24h', now).totals.calls).toBe(0);
  });

  it('groups by the trimmed model name', () => {
    const meter = aggregateUsage([row(' m/x', 1), row('m/x ', 2), row('m/x', 3)], '24h', now);
    const openrouter = meter.connections.find((c) => c.connection.id === 'openrouter')!;
    expect(openrouter.models).toHaveLength(1);
    expect(openrouter.models[0]).toMatchObject({ model: 'm/x', calls: 3 });
  });

  it('marks agy as calls-only through the connection table', () => {
    const meter = aggregateUsage([], '24h', now);
    const flags = Object.fromEntries(meter.connections.map((c) => [c.connection.id, c.connection.tokensReported]));
    expect(flags).toMatchObject({ agy: false, claude: true, ollama: true, openrouter: true });
  });
});

describe('malformed slugs', () => {
  it('sends /x and x/ to Other', () => {
    expect(connectionForModel('/x').id).toBe('other');
    expect(connectionForModel('x/').id).toBe('other');
  });
});
