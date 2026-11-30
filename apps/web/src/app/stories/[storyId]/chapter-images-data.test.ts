import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: vi.fn() }));
vi.mock('@/lib/engine/membership', () => ({ assertMember: vi.fn() }));

import { buildChapterImageViews, imagesStartOpen, type ChapterImageRow } from './chapter-images-data';

const row = (over: Partial<ChapterImageRow>): ChapterImageRow => ({
  id: 'i1', chapter_id: 'c1', status: 'complete', storage_path: 'p/1.png', error: null, created_at: '2026-01-01T00:00:00Z', ...over,
});

describe('buildChapterImageViews', () => {
  it('gives no url for a chapter the member cannot read', () => {
    const views = buildChapterImageViews(['c1'], [row({}), row({ id: 'i2', chapter_id: 'hidden', storage_path: 'p/2.png' })], new Map([['p/1.png', 'u1'], ['p/2.png', 'u2']]), false);
    expect(views.get('c1')?.[0]?.url).toBe('u1');
    expect(views.has('hidden')).toBe(false);
    expect(JSON.stringify([...views])).not.toContain('u2');
  });

  it('shows queued and failed rows to managers only', () => {
    const rows = [row({ id: 'q', status: 'queued', storage_path: null, created_at: '2026-01-01T23:59:00Z' }), row({ id: 'f', status: 'failed', storage_path: null, error: 'bridge down', created_at: '2026-01-02T00:00:00Z' })];
    const now = Date.parse('2026-01-02T00:05:00Z');
    const member = buildChapterImageViews(['c1'], rows, new Map(), false, now).get('c1');
    const gm = buildChapterImageViews(['c1'], rows, new Map(), true, now).get('c1');
    expect(member ?? []).toEqual([]);
    expect(JSON.stringify([...buildChapterImageViews(['c1'], rows, new Map(), false, now)])).not.toContain('bridge down');
    expect(gm?.map((v) => v.status)).toEqual(['queued', 'failed']);
    expect(gm?.[1]?.error).toBe('bridge down');
  });

  it('gives players finished images only', () => {
    const rows = [row({ id: 'ok' }), row({ id: 'q', status: 'queued', storage_path: null, created_at: '2026-01-02T00:00:00Z' }), row({ id: 'f', status: 'failed', storage_path: null, error: 'secret', created_at: '2026-01-03T00:00:00Z' })];
    const views = buildChapterImageViews(['c1'], rows, new Map([['p/1.png', 'u']]), false).get('c1');
    expect(views?.map((v) => v.id)).toEqual(['ok']);
  });

  it('hides a failed attempt once a later one succeeded, without dropping rows otherwise', () => {
    const views = buildChapterImageViews(['c1'], [row({ id: 'old', status: 'failed', storage_path: null }), row({ id: 'new', created_at: '2026-02-01T00:00:00Z' })], new Map([['p/1.png', 'u']]), true);
    expect(views.get('c1')?.map((v) => v.id)).toEqual(['new']);
  });
});

describe('stale queued rows', () => {
  const now = Date.parse('2026-01-01T01:00:00Z');
  it('shows a queued row older than 15 minutes as failed and retryable for managers', () => {
    const rows = [row({ id: 'q', status: 'queued', storage_path: null, created_at: '2026-01-01T00:00:00Z' })];
    const gm = buildChapterImageViews(['c1'], rows, new Map(), true, now).get('c1');
    expect(gm?.[0]?.status).toBe('failed');
    expect(gm?.[0]?.error).toMatch(/try again/i);
    expect(buildChapterImageViews(['c1'], rows, new Map(), false, now).get('c1')).toEqual([]);
  });
  it('keeps a fresh queued row queued', () => {
    const rows = [row({ id: 'q', status: 'queued', storage_path: null, created_at: '2026-01-01T00:55:00Z' })];
    expect(buildChapterImageViews(['c1'], rows, new Map(), true, now).get('c1')?.[0]?.status).toBe('queued');
  });
});

describe('imagesStartOpen', () => {
  it('opens only the newest chapter', () => {
    expect(imagesStartOpen('c2', 'c2')).toBe(true);
    expect(imagesStartOpen('c1', 'c2')).toBe(false);
    expect(imagesStartOpen('c1', null)).toBe(false);
  });
});
