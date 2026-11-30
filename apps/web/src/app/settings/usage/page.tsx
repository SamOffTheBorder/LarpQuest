import Link from 'next/link';

import { requireUser } from '@/lib/auth';
import { createServiceRoleClient } from '@/lib/supabase/server';
import {
  USAGE_PERIODS,
  aggregateUsage,
  isUsagePeriod,
  periodStart,
  type UsagePeriod,
  type UsageRow,
} from '@/lib/engine/usage-meter';

import { fetchUsageRows, USAGE_ROW_CAP } from '@/lib/engine/usage-fetch';

const fmt = new Intl.NumberFormat('en-US');

/**
 * Token use per connection and model for the signed-in user, from usage_log.
 * Read with the service role filtered to the user's own rows, as the Spending
 * page does, with the period applied in the query and a row cap.
 */
export default async function UsageSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const user = await requireUser();
  const { period: rawPeriod } = await searchParams;
  const period: UsagePeriod = isUsagePeriod(rawPeriod) ? rawPeriod : '7d';
  const now = new Date();
  const start = periodStart(period, now);

  const db = createServiceRoleClient();
  const { rows, capped, error } = await fetchUsageRows(async (from, to) => {
    let query = db
      .from('usage_log')
      .select('model, prompt_tokens, completion_tokens, cost_usd, succeeded, created_at')
      .eq('user_id', user.id);
    if (start !== null) query = query.gte('created_at', start);
    const { data, error: pageError } = await query
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, to);
    return { data: (data ?? []) as UsageRow[], error: pageError };
  });
  const meter = aggregateUsage(rows, period, now);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-8">
      <div>
        <h1 className="font-heading text-xl font-semibold sm:text-2xl">Usage</h1>
        <p className="text-sm text-muted-foreground">
          Tokens used by your account, per connection and model. Subscription and local routes
          are not billed per call, so their cost shows $0.00.
        </p>
      </div>

      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {USAGE_PERIODS.map((p) => (
          <Link
            key={p.id}
            href={`/settings/usage?period=${p.id}`}
            aria-current={p.id === period ? 'page' : undefined}
            className={`rounded-lg border px-3 py-1.5 text-sm ${p.id === period ? 'border-foreground bg-muted font-medium' : 'border-border text-muted-foreground'}`}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          Could not load your usage. Try again shortly.
        </p>
      ) : (
        <>
          <div className="rounded-lg border border-border p-4">
            <p className="text-sm text-muted-foreground">Total tokens</p>
            <p className="font-heading text-2xl font-semibold">{fmt.format(meter.totals.totalTokens)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {fmt.format(meter.totals.calls)} calls, {fmt.format(meter.totals.failedCalls)} failed,
              ${meter.totals.costUsd.toFixed(2)}
            </p>
          </div>

          {capped && (
            <p role="status" className="text-sm text-muted-foreground">
              Showing only your newest {fmt.format(USAGE_ROW_CAP)} calls in this period; totals are partial.
            </p>
          )}

          {meter.connections.map((c) => (
            <section key={c.connection.id} className="rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-heading text-base font-semibold">{c.connection.label}</h2>
                <p className="text-sm text-muted-foreground">
                  {c.connection.tokensReported
                    ? `${fmt.format(c.totalTokens)} tokens (${Math.round(c.tokenShare * 100)}%) · `
                    : 'Calls only (this route records no tokens) · '}
                  {fmt.format(c.calls)} calls ({fmt.format(c.failedCalls)} failed) · ${c.costUsd.toFixed(2)}
                </p>
              </div>
              {c.connection.tokensReported && (
              <div
                role="meter"
                aria-label={`${c.connection.label} share of tokens`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(c.tokenShare * 100)}
                className="mt-2 h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div className="h-full bg-primary" style={{ width: `${c.tokenShare * 100}%` }} />
              </div>
              )}
              {c.models.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No calls in this period.</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="py-1 pr-3 font-normal">Model</th>
                        <th className="py-1 pr-3 text-right font-normal">Calls</th>
                        <th className="py-1 pr-3 text-right font-normal">Failed</th>
                        <th className="py-1 pr-3 text-right font-normal">Prompt</th>
                        <th className="py-1 pr-3 text-right font-normal">Completion</th>
                        <th className="py-1 pr-3 text-right font-normal">Total</th>
                        <th className="py-1 text-right font-normal">Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {c.models.map((m) => (
                        <tr key={m.model} className="border-t border-border">
                          <td className="py-1 pr-3 break-all">{m.model}</td>
                          <td className="py-1 pr-3 text-right">{fmt.format(m.calls)}</td>
                          <td className="py-1 pr-3 text-right">{fmt.format(m.failedCalls)}</td>
                          <td className="py-1 pr-3 text-right">{c.connection.tokensReported ? fmt.format(m.promptTokens) : '-'}</td>
                          <td className="py-1 pr-3 text-right">{c.connection.tokensReported ? fmt.format(m.completionTokens) : '-'}</td>
                          <td className="py-1 pr-3 text-right">{c.connection.tokensReported ? fmt.format(m.totalTokens) : '-'}</td>
                          <td className="py-1 text-right">${m.costUsd.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
