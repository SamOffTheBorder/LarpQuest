import 'server-only';

import { inngest } from '@/inngest/client';
import { sweepDeadlines } from '@/lib/engine/deadlines';
import { runOneExtraction } from '@/lib/engine/extraction-worker';
import { runOneMemoryJob } from '@/lib/engine/memory-worker';
import { drainQueue } from '@/lib/worker/drain';
import { localWorkersEnabled } from '@/lib/worker/local-workers';
import { runExclusive } from '@/lib/worker/single-flight';

/**
 * Local sweep: drains the extraction, memory and deadline queues the same way
 * the /api/worker routes do, so chapters missed by a crash or a closed browser
 * are picked up while the Inngest dev server runs. The worker routes and their
 * auth are unchanged; hosted deployments keep using them via cron.
 */
export const queueSweep = inngest.createFunction(
  { id: 'queue-sweep', retries: 0, triggers: [{ cron: '*/5 * * * *' }] },
  async ({ step }: { step: { run: <T>(name: string, fn: () => Promise<T>) => Promise<T> } }) => {
    // Local play only: hosted deployments use the worker crons instead.
    if (!localWorkersEnabled()) return { skipped: 'local workers disabled' };
    const extraction = await step.run('drain-extraction', () =>
      runExclusive(() => drainQueue(() => runOneExtraction())),
    );
    const memory = await step.run('drain-memory', () => runExclusive(() => drainQueue(() => runOneMemoryJob())));
    const deadlines = await step.run('sweep-deadlines', () => sweepDeadlines());
    return { extraction, memory, deadlines };
  },
);
