import { describe, expect, it } from 'vitest';
import { anyImageQueued, BATCH_GAP_MS, buildLatestBatches, FAILED_PLACEHOLDER_PROMPT, latestBatchRows, STALE_QUEUED_MS, type BatchRow } from './chapter-images-batch';

const row = (id: string, status: string, sec: number, path: string | null = null, chapter = 'c1'): BatchRow => ({
  id,
  chapter_id: chapter,
  status,
  storage_path: path,
  created_at: new Date(Date.UTC(2026, 10, 25, 12, 0, 0) + sec * 1000).toISOString(),
});

describe('buildLatestBatches', () => {
  it('keeps only the newest batch, in story order, and counts failed as done', () => {
    const rows = [row('old', 'complete', -600, 'p0'), row('b', 'queued', 1), row('a', 'complete', 0, 'p1'), row('c', 'failed', 2)];
    const out = buildLatestBatches(['c1'], rows, new Map([['p1', 'https://u/1']]), Date.UTC(2026, 10, 25, 12, 0, 5));
    const ch = out.c1!;
    expect(ch.images.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(ch.images[0]).toMatchObject({ status: 'complete', url: 'https://u/1', order: 0 });
    expect(ch).toMatchObject({ done: 2, total: 3, failed: 1 });
    expect(anyImageQueued(out)).toBe(true);
  });
  it('keeps a legacy chapter whose rows are about 90 s apart as one batch', () => {
    const rows = [row('a', 'complete', 0, 'p1'), row('b', 'complete', 90, 'p2'), row('c', 'complete', 185, 'p3'), row('d', 'complete', 300, 'p4')];
    const ch = buildLatestBatches(['c1'], rows, new Map())['c1']!;
    expect(ch.images.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('splits two batches whose gap is larger than the chain gap', () => {
    const rows = [row('a', 'complete', 0, 'p1'), row('b', 'complete', 1, 'p2'), row('c', 'queued', 1 + BATCH_GAP_MS / 1000 + 5), row('d', 'queued', 1 + BATCH_GAP_MS / 1000 + 6)];
    expect(buildLatestBatches(['c1'], rows, new Map())['c1']!.images.map((i) => i.id)).toEqual(['c', 'd']);
  });
  it('ignores the whole-failure placeholder so earlier complete images stay', () => {
    const placeholder: BatchRow = { ...row('z', 'failed', 3600), prompt: FAILED_PLACEHOLDER_PROMPT };
    const rows = [row('a', 'complete', 0, 'p1'), row('b', 'complete', 1, 'p2'), placeholder];
    const ch = buildLatestBatches(['c1'], rows, new Map([['p1', 'u1'], ['p2', 'u2']]))['c1']!;
    expect(ch.images.map((i) => i.id)).toEqual(['a', 'b']);
    expect(ch.failed).toBe(0);
  });
  it('treats queued rows older than the stale cutoff as failed so polling can stop', () => {
    const rows = [row('a', 'queued', 0), row('b', 'complete', 1, 'p')];
    const now = Date.UTC(2026, 10, 25, 12, 0, 0) + STALE_QUEUED_MS + 5000;
    const out = buildLatestBatches(['c1'], rows, new Map([['p', 'u']]), now);
    expect(out['c1']!.images[0]!.status).toBe('failed');
    expect(anyImageQueued(out)).toBe(false);
    const fresh = buildLatestBatches(['c1'], rows, new Map(), Date.UTC(2026, 10, 25, 12, 0, 10));
    expect(anyImageQueued(fresh)).toBe(true);
  });
  it('latestBatchRows returns only the latest batch, so only its paths need signing', () => {
    const rows = [row('old', 'complete', -900, 'p0'), row('a', 'complete', 0, 'p1')];
    expect(latestBatchRows(['c1'], rows)['c1']!.map((r) => r.storage_path)).toEqual(['p1']);
  });
  it('ignores chapters the viewer may not see and reports finished batches as not queued', () => {
    const out = buildLatestBatches(['c1'], [row('x', 'complete', 0, 'p', 'other'), row('y', 'complete', 0, 'p')], new Map());
    expect(Object.keys(out)).toEqual(['c1']);
    expect(out.c1!.images[0]!.url).toBeNull();
    expect(anyImageQueued(out)).toBe(false);
  });
});
