'use client';

import { useEffect, useState } from 'react';

import { createClient } from '@/lib/supabase/client';
import type { ResearchJobStatus } from '@/lib/research/drafts';
import { Badge } from '@/components/ui/badge';

/**
 * Live per-stage progress via Supabase Realtime on `research_jobs`
 * (research-pipeline spec, "Progress is streamed") — no polling. The initial
 * snapshot comes from the server component that renders this; the
 * subscription only applies updates from that point forward, so a browser
 * that opens the page mid-pipeline still starts from accurate state.
 */

const STAGE_LABELS: Record<string, string> = {
  scoping: 'Scoping',
  rules_mechanics: 'Rules & Mechanics',
  progression: 'Power / Progression',
  entities: 'Canonical Entities',
  timeline: 'Timeline & Canon State',
  schema_derivation: 'Schema Derivation',
  rule_pack: 'Rule Pack',
  gaps: 'Confidence & Gaps',
};

const STATUS_VARIANT: Record<
  ResearchJobStatus['status'],
  'success' | 'warning' | 'destructive' | 'outline'
> = {
  queued: 'outline',
  running: 'warning',
  complete: 'success',
  failed: 'destructive',
  skipped: 'outline',
};

interface ResearchJobRow {
  stage: string;
  status: string;
  attempt_count: number;
  output: unknown;
  previous_output: unknown;
  last_error: string | null;
  updated_at: string;
}

function fromRow(row: ResearchJobRow): ResearchJobStatus {
  return {
    stage: row.stage as ResearchJobStatus['stage'],
    status: row.status as ResearchJobStatus['status'],
    attemptCount: row.attempt_count,
    output: row.output,
    previousOutput: row.previous_output,
    lastError: row.last_error,
    updatedAt: row.updated_at,
  };
}

export function JobsStatusBar({
  draftId,
  initialJobs,
}: {
  draftId: string;
  initialJobs: ResearchJobStatus[];
}) {
  const [jobs, setJobs] = useState(initialJobs);
  // Baseline for the ETA. A ref-like lazy initial state so it is fixed at
  // mount rather than moving on every re-render.
  const [startedAt] = useState(() => Date.now());

  useEffect(() => {
    const supabase = createClient();

    const channel = supabase
      .channel(`research_jobs:${draftId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'research_jobs', filter: `draft_id=eq.${draftId}` },
        (payload) => {
          const updated = fromRow(payload.new as ResearchJobRow);
          setJobs((current) => current.map((job) => (job.stage === updated.stage ? updated : job)));
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [draftId]);

  const allDone = jobs.every((job) => job.status === 'complete' || job.status === 'skipped' || job.status === 'failed');

  const finished = jobs.filter(
    (job) => job.status === 'complete' || job.status === 'skipped' || job.status === 'failed',
  ).length;
  const percent = jobs.length === 0 ? 0 : Math.round((finished / jobs.length) * 100);
  const running = jobs.find((job) => job.status === 'running');
  const eta = useEta(startedAt, finished, jobs.length, allDone);

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">
          {allDone
            ? 'Research finished'
            : running !== undefined
              ? `Researching: ${STAGE_LABELS[running.stage] ?? running.stage}…`
              : 'Research in progress…'}
        </p>
        <p className="text-xs tabular-nums text-muted-foreground">
          {finished} of {jobs.length}
          {!allDone && eta !== null && ` · about ${eta} left`}
        </p>
      </div>

      <div
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Research progress"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {jobs.map((job) => (
          <Badge key={job.stage} variant={STATUS_VARIANT[job.status]}>
            {STAGE_LABELS[job.stage] ?? job.stage}: {job.status}
          </Badge>
        ))}
      </div>
    </div>
  );
}

/**
 * Rough time remaining, from how long the finished stages actually took on
 * this machine rather than from a hardcoded guess — local Ollama and a hosted
 * provider differ by an order of magnitude, and the stages differ from each
 * other too. Returns null until at least one stage has finished, because an
 * estimate from a sample of zero is worse than no estimate.
 *
 * `now` ticks once a second so the figure counts down while a long stage runs
 * instead of freezing between Realtime updates.
 */
function useEta(
  startedAt: number,
  finished: number,
  total: number,
  allDone: boolean,
): string | null {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (allDone) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [allDone]);

  if (allDone || finished === 0 || finished >= total) return null;

  const elapsed = now - startedAt;
  if (elapsed <= 0) return null;

  const remaining = Math.round((elapsed / finished) * (total - finished));
  return formatDuration(remaining);
}

function formatDuration(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;

  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}
