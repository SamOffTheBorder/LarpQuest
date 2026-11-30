import { describe, expect, it } from 'vitest';

import {
  assertLoopback,
  liveHits,
  measure,
  parseQueryFile,
  topKOverlap,
  topKeys,
  hitKey,
  type Hit,
  type QueryFile,
} from './measure-retrieval';

const hit = (n: number, score = 0): Hit => ({ turnNumber: n, score });
const file: QueryFile = { queries: [{ id: 'q1', query: 'gate', embedding: [0.1, 0.2] }] };

describe('measure-retrieval', () => {
  it('computes top-K overlap', () => {
    expect(topKOverlap(['a', 'b', 'c', 'd'], ['c', 'd', 'z'])).toBe(0.5);
    expect(topKOverlap([], ['a'])).toBe(0);
  });

  it('drops non-live chapters and arcs that span one', () => {
    const arc: Hit = { turnNumber: 9, arcRange: { fromChapter: 5, toChapter: 9 }, score: 0 };
    const hits: Hit[] = [hit(1), hit(2), arc];
    expect(liveHits(hits, new Set([2]))).toEqual([hit(1), arc]);
    expect(liveHits(hits, new Set([2, 7])).map((h) => h.turnNumber)).toEqual([1]);
  });

  it('reports skipped when there are no recorded queries', async () => {
    const report = await measure({ queries: [] }, { vector: async () => [], fts: null }, new Set());
    expect(report.skipped).toMatch(/no recorded queries/);
  });

  it('measures overlap using live chapters only', async () => {
    const report = await measure(
      file,
      { vector: async () => [hit(1), hit(2), hit(3)], fts: async () => [hit(2), hit(3), hit(4)] },
      new Set([3]),
      3,
    );
    expect(report.results[0]).toEqual({ id: 'q1', vector: ['ch:1', 'ch:2'], fts: ['ch:2', 'ch:4'], overlap: 0.5 });
    expect(report.skipped).toBeNull();
  });

  it('sorts chapter and arc hits together by score before cutting to k', () => {
    const arc: Hit = { turnNumber: 9, arcRange: { fromChapter: 5, toChapter: 9 }, score: 0.9 };
    expect(topKeys([hit(1, 0.5), hit(2, 0.6), arc], new Set(), 2)).toEqual(['arc:5-9', 'ch:2']);
  });

  it('keys an arc and a chapter with the same number distinctly', () => {
    const arc: Hit = { turnNumber: 9, arcRange: { fromChapter: 5, toChapter: 9 }, score: 0 };
    expect(hitKey(arc)).not.toBe(hitKey(hit(9)));
    expect(topKeys([hit(9, 1), arc], new Set(), 5)).toEqual(['ch:9', 'arc:5-9']);
  });

  it('skips FTS when the RPC is absent', async () => {
    const report = await measure(file, { vector: async () => [hit(1)], fts: null }, new Set());
    expect(report.results[0]?.fts).toBeNull();
    expect(report.meanOverlap).toBeNull();
    expect(report.skipped).toMatch(/FTS/);
  });

  it('parses the query file and rejects malformed input', () => {
    expect(parseQueryFile('{"queries":[]}').queries).toEqual([]);
    expect(() => parseQueryFile('{}')).toThrow();
    expect(() => parseQueryFile('{"queries":[{"id":"a"}]}')).toThrow();
  });

  it('refuses non-loopback hosts', () => {
    expect(() => assertLoopback('https://example.com')).toThrow();
    expect(assertLoopback('http://127.0.0.1:55321').hostname).toBe('127.0.0.1');
  });
});
