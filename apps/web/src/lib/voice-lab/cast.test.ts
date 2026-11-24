import { describe, expect, it } from 'vitest';

import {
  addCastMembers,
  buildSnapshotCharacters,
  removeCastMembers,
  type CastableEntity,
  type VoiceCastRepo,
} from './cast';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function entity(n: number, over: Partial<CastableEntity> = {}): CastableEntity {
  return { id: uuid(n), type: 'character', name: `Char ${n}`, status: 'active', data: { description: `desc ${n}` }, updatedAt: '2026-11-23T00:00:00Z', ...over };
}

describe('buildSnapshotCharacters', () => {
  it('returns nothing for an empty cast', () => {
    const entities = Array.from({ length: 36 }, (_, i) => entity(i + 1));
    expect(buildSnapshotCharacters(entities, new Set())).toEqual([]);
  });

  it('returns only the 3 cast members out of 36 characters', () => {
    const entities = Array.from({ length: 36 }, (_, i) => entity(i + 1));
    const result = buildSnapshotCharacters(entities, new Set([uuid(2), uuid(10), uuid(36)]));
    expect(result.map((c) => c.entityId)).toEqual([uuid(2), uuid(10), uuid(36)]);
    expect(result[0]).toMatchObject({ name: 'Char 2', description: 'desc 2', type: 'character' });
  });

  it('excludes an archived cast member', () => {
    const entities = [entity(1), entity(2, { status: 'archived' })];
    expect(buildSnapshotCharacters(entities, new Set([uuid(1), uuid(2)])).map((c) => c.entityId)).toEqual([uuid(1)]);
  });

  it('excludes cast ids that are not characters', () => {
    const entities = [entity(1, { type: 'location' })];
    expect(buildSnapshotCharacters(entities, new Set([uuid(1)]))).toEqual([]);
  });
});

function fakeRepo() {
  const members = new Set<string>();
  const history: { entityId: string; to: boolean; isReversal: boolean }[] = [];
  const repo: VoiceCastRepo = {
    async listCastEntityIds() { return new Set(members); },
    async add(_s, entityId) {
      if (members.has(entityId)) return false;
      members.add(entityId);
      history.push({ entityId, to: true, isReversal: false });
      return true;
    },
    async remove(_s, entityId) {
      if (!members.delete(entityId)) return false;
      history.push({ entityId, to: false, isReversal: true });
      return true;
    },
  };
  return { repo, members, history };
}

describe('cast membership changes', () => {
  it('adds members, reports duplicates as unchanged, and de-duplicates input', async () => {
    const { repo, members } = fakeRepo();
    expect((await addCastMembers(repo, 's', 'u', [uuid(1), uuid(1), uuid(2)])).changed).toEqual([uuid(1), uuid(2)]);
    expect(await addCastMembers(repo, 's', 'u', [uuid(1)])).toEqual({ changed: [], unchanged: [uuid(1)] });
    expect(members.size).toBe(2);
  });

  it('removal appends a compensating history row and never deletes history', async () => {
    const { repo, history } = fakeRepo();
    await addCastMembers(repo, 's', 'u', [uuid(1)]);
    await removeCastMembers(repo, 's', 'u', [uuid(1)]);
    expect(history).toEqual([
      { entityId: uuid(1), to: true, isReversal: false },
      { entityId: uuid(1), to: false, isReversal: true },
    ]);
  });

  it('rejects non-uuid ids and empty lists', async () => {
    const { repo } = fakeRepo();
    await expect(addCastMembers(repo, 's', 'u', ['nope'])).rejects.toThrow();
    await expect(removeCastMembers(repo, 's', 'u', [])).rejects.toThrow();
  });
});
