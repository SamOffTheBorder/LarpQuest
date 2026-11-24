import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { VisibleSheet } from '@/lib/export/character-sheet';

const SID = '11111111-1111-4111-8111-111111111111';
const EID = '22222222-2222-4222-8222-222222222222';
const state = vi.hoisted(() => ({ user: true, sheet: null as unknown, fail: false }));
vi.mock('@/lib/auth', () => ({
  requireUserForApi: async () => (state.user ? { id: 'session-user' } : null),
}));
vi.mock('@/lib/export/visible-sheet', () => ({
  getVisibleSheet: vi.fn(async () => {
    if (state.fail) throw new Error('secret db detail');
    return state.sheet;
  }),
}));

const { GET } = await import('./route');
const { getVisibleSheet } = await import('@/lib/export/visible-sheet');

const base: VisibleSheet = {
  entityId: EID,
  storyId: SID,
  name: 'Kira/../Vale',
  entityType: 'hero',
  status: 'active',
  storyTitle: 'Saga',
  fields: [{ key: 'a', label: 'A', type: 'string', value: 'visible' }],
  privateFields: [{ key: 'p', label: 'P', type: 'string', value: 'sealed' }],
};

const call = (qs: string, ids: { storyId: string; entityId: string } = { storyId: SID, entityId: EID }) =>
  GET(new Request(`http://localhost/x/sheet-export${qs}`), { params: Promise.resolve(ids) });

beforeEach(() => {
  state.user = true;
  state.sheet = base;
  state.fail = false;
  vi.clearAllMocks();
});

describe('sheet-export route', () => {
  it('401 when signed out, before any read', async () => {
    state.user = false;
    expect((await call('')).status).toBe(401);
    expect(getVisibleSheet).not.toHaveBeenCalled();
  });

  it('uses the session user, ignoring any user id in the query', async () => {
    await call('?userId=attacker&role=gm');
    expect(getVisibleSheet).toHaveBeenCalledWith(SID, EID, 'session-user');
  });

  it('404 for a non-member or hidden entity', async () => {
    state.sheet = null;
    const res = await call('?format=json');
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('visible');
  });

  it('400 for a bad format or private mode', async () => {
    expect((await call('?format=pdf')).status).toBe(400);
    expect((await call('?private=maybe')).status).toBe(400);
    expect(getVisibleSheet).not.toHaveBeenCalled();
  });

  it('500 without leaking the error', async () => {
    state.fail = true;
    const res = await call('');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('secret');
  });

  it('markdown download: attachment, no-store, safe name, private dropped by default', async () => {
    const res = await call('?format=markdown');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toContain('attachment');
    expect(disposition).toContain('filename="Kira.Vale.md"');
    const body = await res.text();
    expect(body).toContain('visible');
    expect(body).not.toContain('sealed');
  });

  it('json download round-trips and gets the private suffix only when private is included', async () => {
    const res = await call('?format=json&private=include');
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('content-disposition')).toContain('-with-private.json');
    const parsed = JSON.parse(await res.text());
    expect(parsed.fields[0]).toMatchObject({ key: 'a', value: 'visible' });
    expect(parsed.privateFields[0]).toMatchObject({ key: 'p', value: 'sealed' });
  });

  it('json without include has no private values', async () => {
    const parsed = JSON.parse(await (await call('?format=json')).text());
    expect(parsed.privateFields).toBeUndefined();
  });

  it('404 for a non-UUID id, before any read', async () => {
    expect((await call('', { storyId: 'nope', entityId: EID })).status).toBe(404);
    expect((await call('', { storyId: SID, entityId: "x'; drop" })).status).toBe(404);
    expect(getVisibleSheet).not.toHaveBeenCalled();
  });

  it('an emoji at the truncation point still gives a safe download', async () => {
    state.sheet = { ...base, name: `${'x'.repeat(59)}\u{1F600}\u{1F600}` };
    const res = await call('');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toContain('attachment');
  });

  it('json carries the spec envelope', async () => {
    const parsed = JSON.parse(await (await call('?format=json')).text());
    expect(parsed).toMatchObject({
      format: 'storyforge.character-sheet',
      version: 1,
      story: { id: SID, title: 'Saga' },
      entity: { id: EID, status: 'active' },
    });
    expect(typeof parsed.exportedAt).toBe('string');
  });
});
