import { beforeEach, describe, expect, it } from 'vitest';
import { runExclusive } from './single-flight';

const KEY = Symbol.for('storyforge.worker.single-flight');

beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[KEY];
});

const tick = () => new Promise((r) => setTimeout(r, 5));

describe('runExclusive', () => {
  it('runs a job that starts after a rejected job', async () => {
    const failed = runExclusive(async () => {
      throw new Error('boom');
    });
    failed.catch(() => undefined);
    const next = await runExclusive(async () => 'ok');
    expect(next).toBe('ok');
  });

  it('runs jobs in order without overlapping', async () => {
    const log: string[] = [];
    let active = 0;
    let maxActive = 0;
    const job = (name: string) => async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      log.push(`start ${name}`);
      await tick();
      log.push(`end ${name}`);
      active--;
    };
    await Promise.all([
      runExclusive(job('a')),
      runExclusive(job('b')),
      runExclusive(job('c')),
    ]);
    expect(maxActive).toBe(1);
    expect(log).toEqual([
      'start a', 'end a', 'start b', 'end b', 'start c', 'end c',
    ]);
  });

  it('gives the caller of a failed job its error', async () => {
    await expect(
      runExclusive(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});
