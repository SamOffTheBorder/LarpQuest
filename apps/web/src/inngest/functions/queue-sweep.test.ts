import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  drained: [] as string[],
  sweep: vi.fn(),
}));
vi.mock('@/inngest/client', () => ({ inngest: { createFunction: (_config: unknown, handler: unknown) => handler } }));
vi.mock('@/lib/engine/extraction-worker', () => ({ runOneExtraction: () => 'extraction-runner' }));
vi.mock('@/lib/engine/memory-worker', () => ({ runOneMemoryJob: () => 'memory-runner' }));
vi.mock('@/lib/engine/deadlines', () => ({ sweepDeadlines: state.sweep }));
vi.mock('@/lib/worker/drain', () => ({
  drainQueue: async (runner: () => unknown) => {
    state.drained.push(String(runner()));
    return { processed: 0 };
  },
}));
const { queueSweep } = await import('./queue-sweep');

beforeEach(() => {
  state.drained.length = 0;
  state.sweep.mockReset().mockResolvedValue({ checked: 0, locked: 0, blocked: 0 });
});

it('drains extraction, memory and deadlines in order', async () => {
  const steps: string[] = [];
  const result = await (queueSweep as unknown as (a: unknown) => Promise<Record<string, unknown>>)({
    step: { run: async (name: string, fn: () => unknown) => { steps.push(name); return fn(); } },
  });
  expect(steps).toEqual(['drain-extraction', 'drain-memory', 'sweep-deadlines']);
  expect(state.drained).toEqual(['extraction-runner', 'memory-runner']);
  expect(state.sweep).toHaveBeenCalledTimes(1);
  expect(Object.keys(result)).toEqual(['extraction', 'memory', 'deadlines']);
});

it('returns early without draining when local workers are disabled', async () => {
  vi.stubEnv('VERCEL', '1');
  try {
    const steps: string[] = [];
    const result = await (queueSweep as unknown as (a: unknown) => Promise<Record<string, unknown>>)({
      step: { run: async (name: string, fn: () => unknown) => { steps.push(name); return fn(); } },
    });
    expect(steps).toEqual([]);
    expect(state.drained).toEqual([]);
    expect(state.sweep).not.toHaveBeenCalled();
    expect(result).toEqual({ skipped: 'local workers disabled' });
  } finally {
    vi.unstubAllEnvs();
  }
});
