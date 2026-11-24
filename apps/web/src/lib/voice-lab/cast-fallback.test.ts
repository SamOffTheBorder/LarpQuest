import { describe, expect, it } from 'vitest';

import { buildSnapshotCharactersWithFallback, resolveSnapshotCast, VoiceCastQueryError, type CastableEntity } from './cast';

const e = (n: number, over: Partial<CastableEntity> = {}): CastableEntity => ({ id: `id${n}`, type: 'character', name: `C${n}`, status: 'active', data: {}, updatedAt: 't', ...over });

describe('resolveSnapshotCast (interim, voice-lab-revamp 1.4)', () => {
  it('missing table (42P01) means no cast', async () => {
    expect(await resolveSnapshotCast(async () => { throw new VoiceCastQueryError('x', '42P01'); })).toBeNull();
  });
  it('PostgREST missing table (PGRST205) means no cast', async () => {
    expect(await resolveSnapshotCast(async () => { throw new VoiceCastQueryError('x', 'PGRST205'); })).toBeNull();
  });
  it('empty cast means no cast', async () => {
    expect(await resolveSnapshotCast(async () => new Set())).toBeNull();
  });
  it('non-empty cast is kept', async () => {
    expect(await resolveSnapshotCast(async () => new Set(['id1']))).toEqual(new Set(['id1']));
  });
  it('other database errors still fail', async () => {
    await expect(resolveSnapshotCast(async () => { throw new VoiceCastQueryError('denied', '42501'); })).rejects.toThrow('denied');
    await expect(resolveSnapshotCast(async () => { throw new Error('boom'); })).rejects.toThrow('boom');
  });
});

describe('buildSnapshotCharactersWithFallback', () => {
  const entities = [e(1), e(2), e(3, { status: 'archived' }), e(4, { type: 'location' })];
  it('null cast returns every active character', () => {
    expect(buildSnapshotCharactersWithFallback(entities, null).map((c) => c.entityId)).toEqual(['id1', 'id2']);
  });
  it('non-empty cast filters', () => {
    expect(buildSnapshotCharactersWithFallback(entities, new Set(['id2'])).map((c) => c.entityId)).toEqual(['id2']);
  });
});
