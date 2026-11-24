import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  member: true,
  entity: null as null | Record<string, unknown>,
  entityMember: true,
}));

class FakeEntityNotFound extends Error {}
class FakeNotAMember extends Error {}
class FakeStoryNotFound extends Error {}

vi.mock('@/lib/engine/membership', () => ({
  isMember: vi.fn(async () => state.member),
  NotAMemberError: FakeNotAMember,
}));
vi.mock('@/lib/engine/entities', () => ({
  EntityNotFoundError: FakeEntityNotFound,
  getEntity: vi.fn(async () => {
    if (state.entity === null) throw new FakeEntityNotFound('missing');
    if (!state.entityMember) throw new FakeNotAMember('no');
    return state.entity;
  }),
}));
vi.mock('@/lib/engine/stories', () => ({
  StoryNotFoundError: FakeStoryNotFound,
  getStory: vi.fn(async () => ({ title: 'Saga', universeId: null, universeVersion: null })),
}));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: vi.fn() }));

const { getVisibleSheet } = await import('./visible-sheet');
const { getEntity } = await import('@/lib/engine/entities');

beforeEach(() => {
  vi.clearAllMocks();
  state.member = true;
  state.entityMember = true;
  state.entity = {
    id: 'e1',
    storyId: 's1',
    type: 'hero',
    name: 'Kira',
    status: 'active',
    data: { a: 1 },
  };
});

describe('getVisibleSheet', () => {
  it('returns the sheet for a member with status and story title, public fields only', async () => {
    const sheet = await getVisibleSheet('s1', 'e1', 'u1');
    expect(sheet?.fields.map((f) => f.key)).toEqual(['a']);
    expect(sheet?.status).toBe('active');
    expect(sheet?.storyTitle).toBe('Saga');
    expect(sheet?.privateFields).toEqual([]);
  });

  it('gives a spectator the public sheet (spectators are members)', async () => {
    expect(await getVisibleSheet('s1', 'e1', 'spectator-user')).not.toBeNull();
  });

  it('decides membership before reading any entity data', async () => {
    state.member = false;
    expect(await getVisibleSheet('s1', 'e1', 'u1')).toBeNull();
    expect(getEntity).not.toHaveBeenCalled();
  });

  it('returns null for a missing entity', async () => {
    state.entity = null;
    expect(await getVisibleSheet('s1', 'e1', 'u1')).toBeNull();
  });

  it('returns null for an entity of a story the user cannot read', async () => {
    state.entityMember = false;
    expect(await getVisibleSheet('s1', 'e1', 'u1')).toBeNull();
  });

  it('returns null for an entity that belongs to a different story', async () => {
    state.entity = { id: 'e1', storyId: 'other', type: 'hero', name: 'X', status: 'active', data: {} };
    expect(await getVisibleSheet('s1', 'e1', 'u1')).toBeNull();
  });
});
