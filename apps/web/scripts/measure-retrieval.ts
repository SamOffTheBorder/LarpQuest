/**
 * Task 2.6: compare vector retrieval with lexical (FTS) retrieval on recorded
 * queries. Makes no model or embedding call: query embeddings are recorded in
 * scripts/fixtures/retrieval-queries.json. Local stack only (loopback host,
 * env vars, no .env files). Live chapters only.
 *
 * Run: SUPABASE_LOCAL_URL=... SUPABASE_LOCAL_SERVICE_ROLE_KEY=... STORY_ID=...
 *      npx tsx scripts/measure-retrieval.ts
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { arcTouchesNonLive } from '../src/lib/memory/live-chapters';

export interface RecordedQuery {
  id: string;
  query: string;
  embedding: number[];
  entityIds?: string[];
}

export interface QueryFile {
  note?: string;
  howToRecord?: string;
  queries: RecordedQuery[];
}

export interface Hit {
  /** Chapter turn number, or the arc's last chapter. */
  turnNumber: number;
  arcRange?: { fromChapter: number; toChapter: number };
  /** Similarity (vector) or rank score (FTS); higher is better. */
  score: number;
}

/** Distinct identity: an arc and a chapter sharing a number are different hits. */
export function hitKey(hit: Hit): string {
  return hit.arcRange === undefined ? `ch:${hit.turnNumber}` : `arc:${hit.arcRange.fromChapter}-${hit.arcRange.toChapter}`;
}

/** Live hits, best score first (stable), cut to k, as keys. */
export function topKeys(hits: readonly Hit[], nonLive: ReadonlySet<number>, k: number): string[] {
  return liveHits(hits, nonLive)
    .map((hit, order) => ({ hit, order }))
    .sort((x, y) => y.hit.score - x.hit.score || x.order - y.order)
    .slice(0, k)
    .map(({ hit }) => hitKey(hit));
}

export interface Fetchers {
  vector: (query: RecordedQuery, k: number) => Promise<Hit[]>;
  /** Null when the FTS RPC is not installed (migration 2.1 not applied). */
  fts: ((query: RecordedQuery, k: number) => Promise<Hit[]>) | null;
}

export interface QueryResult {
  id: string;
  vector: string[];
  fts: string[] | null;
  overlap: number | null;
}

export interface Report {
  k: number;
  results: QueryResult[];
  meanOverlap: number | null;
  skipped: string | null;
}

export function parseQueryFile(raw: string): QueryFile {
  const data = JSON.parse(raw) as unknown;
  if (typeof data !== 'object' || data === null || !Array.isArray((data as QueryFile).queries)) {
    throw new Error('Query file must be an object with a "queries" array.');
  }
  const file = data as QueryFile;
  for (const q of file.queries) {
    if (typeof q.id !== 'string' || typeof q.query !== 'string' || !Array.isArray(q.embedding)) {
      throw new Error(`Malformed query entry: ${JSON.stringify(q.id ?? null)}`);
    }
  }
  return file;
}

/** Drop hits touching a non-live chapter; arcs spanning one are dropped whole. */
export function liveHits(hits: readonly Hit[], nonLive: ReadonlySet<number>): Hit[] {
  return hits.filter((hit) =>
    hit.arcRange === undefined ? !nonLive.has(hit.turnNumber) : !arcTouchesNonLive(hit.arcRange, nonLive),
  );
}

/** Share of the vector top-K also present in the FTS top-K (0..1). */
export function topKOverlap(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0) return 0;
  const other = new Set(b);
  return a.filter((n) => other.has(n)).length / a.length;
}

export async function measure(
  file: QueryFile,
  fetchers: Fetchers,
  nonLive: ReadonlySet<number>,
  k = 5,
): Promise<Report> {
  if (file.queries.length === 0) {
    return { k, results: [], meanOverlap: null, skipped: 'no recorded queries: skipped' };
  }
  const results: QueryResult[] = [];
  for (const query of file.queries) {
    const vector = topKeys(await fetchers.vector(query, k * 3), nonLive, k);
    const fts =
      fetchers.fts === null
        ? null
        : topKeys(await fetchers.fts(query, k * 3), nonLive, k);
    results.push({ id: query.id, vector, fts, overlap: fts === null ? null : topKOverlap(vector, fts) });
  }
  const overlaps = results.map((r) => r.overlap).filter((o): o is number => o !== null);
  return {
    k,
    results,
    meanOverlap: overlaps.length === 0 ? null : overlaps.reduce((s, o) => s + o, 0) / overlaps.length,
    skipped: fetchers.fts === null ? 'FTS RPC not installed (migration 2.1 not applied): FTS skipped' : null,
  };
}

export function assertLoopback(rawUrl: string): URL {
  const url = new URL(rawUrl);
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
    throw new Error(`Refusing non-local URL host: ${url.hostname}`);
  }
  return url;
}

interface Env {
  base: URL;
  key: string;
  storyId: string;
}

function readEnv(): Env {
  const base = process.env.SUPABASE_LOCAL_URL;
  const key = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY;
  const storyId = process.env.STORY_ID;
  if (!base || !key || !storyId) {
    throw new Error('Set SUPABASE_LOCAL_URL, SUPABASE_LOCAL_SERVICE_ROLE_KEY and STORY_ID (local stack only).');
  }
  return { base: assertLoopback(base), key, storyId };
}

async function rest(env: Env, path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<Response> {
  const url = new URL(env.base.toString());
  const [pathname, search] = path.split('?');
  url.pathname = pathname ?? path;
  url.search = search ?? '';
  const request: RequestInit = {
    method: init.method,
    headers: { apikey: env.key, Authorization: `Bearer ${env.key}`, 'Content-Type': 'application/json' },
  };
  if (init.body !== undefined) request.body = JSON.stringify(init.body);
  return fetch(url, request);
}

interface MatchRow {
  source?: string;
  turn_number?: number;
  from_chapter?: number | null;
  to_chapter?: number | null;
  similarity?: number;
  score?: number;
}

function rowsToHits(rows: MatchRow[], kind: 'chapter' | 'arc' | 'mixed'): Hit[] {
  return rows.flatMap((row): Hit[] => {
    const score = row.similarity ?? row.score ?? 0;
    const isArc = kind === 'arc' || (kind === 'mixed' && row.source === 'arc');
    if (isArc && typeof row.from_chapter === 'number' && typeof row.to_chapter === 'number') {
      return [{ turnNumber: row.to_chapter, arcRange: { fromChapter: row.from_chapter, toChapter: row.to_chapter }, score }];
    }
    return typeof row.turn_number === 'number' ? [{ turnNumber: row.turn_number, score }] : [];
  });
}

async function failure(what: string, res: Response): Promise<Error> {
  return new Error(`${what} failed with status ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

async function main(): Promise<void> {
  const file = parseQueryFile(readFileSync(join(__dirname, 'fixtures', 'retrieval-queries.json'), 'utf8'));
  if (file.queries.length === 0) {
    // Nothing to measure: make no request of any kind.
    console.log('no recorded queries: skipped');
    return;
  }
  const env = readEnv();

  const nonLiveRes = await rest(
    env,
    `/rest/v1/chapters?select=turn_number&story_id=eq.${encodeURIComponent(env.storyId)}` +
      '&or=(hidden_at.not.is.null,archived_at.not.is.null,rolled_back_at.not.is.null)',
    { method: 'GET' },
  );
  if (!nonLiveRes.ok) throw await failure('Non-live read', nonLiveRes);
  const nonLive = new Set(((await nonLiveRes.json()) as { turn_number: number }[]).map((r) => r.turn_number));

  const vectorFetch = async (query: RecordedQuery, count: number): Promise<Hit[]> => {
    const literal = `[${query.embedding.join(',')}]`;
    const body = { p_story_id: env.storyId, p_query_embedding: literal, p_match_count: count };
    const [chapters, arcs] = await Promise.all([
      rest(env, '/rest/v1/rpc/match_chapter_summaries', { method: 'POST', body }),
      rest(env, '/rest/v1/rpc/match_arc_summaries', { method: 'POST', body }),
    ]);
    if (!chapters.ok) throw await failure('match_chapter_summaries', chapters);
    if (!arcs.ok) throw await failure('match_arc_summaries', arcs);
    return [
      ...rowsToHits((await chapters.json()) as MatchRow[], 'chapter'),
      ...rowsToHits((await arcs.json()) as MatchRow[], 'arc'),
    ];
  };

  const ftsBody = (query: RecordedQuery, count: number) => ({
    p_story_id: env.storyId,
    p_query: query.query,
    p_entity_ids: query.entityIds ?? [],
    p_match_count: count,
  });
  // Absent function: PostgREST answers 404. Any other failure is a failed probe, not "not installed".
  const probe = await rest(env, '/rest/v1/rpc/match_summaries_fts', {
    method: 'POST',
    body: ftsBody({ id: 'probe', query: '', embedding: [] }, 1),
  });
  if (!probe.ok && probe.status !== 404) throw await failure('FTS probe', probe);
  const ftsFetch =
    probe.ok
      ? async (query: RecordedQuery, count: number): Promise<Hit[]> => {
          const res = await rest(env, '/rest/v1/rpc/match_summaries_fts', { method: 'POST', body: ftsBody(query, count) });
          if (!res.ok) throw await failure('FTS RPC', res);
          return rowsToHits((await res.json()) as MatchRow[], 'mixed');
        }
      : null;

  const report = await measure(file, { vector: vectorFetch, fts: ftsFetch }, nonLive);
  if (report.skipped !== null) console.log(report.skipped);
  for (const r of report.results) {
    console.log(`${r.id}: vector=[${r.vector.join(',')}] fts=${r.fts === null ? 'n/a' : `[${r.fts.join(',')}]`} overlap=${r.overlap ?? 'n/a'}`);
  }
  if (report.meanOverlap !== null) console.log(`Mean top-${report.k} overlap: ${report.meanOverlap.toFixed(2)}`);
}

if (process.argv[1] && /measure-retrieval\.ts$/.test(process.argv[1])) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
