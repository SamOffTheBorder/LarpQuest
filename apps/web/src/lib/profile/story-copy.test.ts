import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  class InsufficientRoleError extends Error {
    constructor() {
      super('insufficient');
      this.name = 'InsufficientRoleError';
    }
  }
  return {
    InsufficientRoleError,
    roles: new Map<string, string>(),
    createEntity: vi.fn(),
    assignEntity: vi.fn(),
    getUniverseVersion: vi.fn(),
  };
});

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}), createClient: async () => ({}) }));
vi.mock('@/lib/engine/membership', () => ({
  InsufficientRoleError: mocks.InsufficientRoleError,
  assertMember: async (_s: string, userId: string) => {
    if (!mocks.roles.has(userId)) throw new Error('not a member');
  },
  holdsRole: async (_s: string, userId: string, allowed: string[]) => allowed.includes(mocks.roles.get(userId) ?? ''),
}));
vi.mock('@/lib/engine/entities', () => ({ createEntity: mocks.createEntity }));
vi.mock('@/lib/engine/entity-claims', () => ({ assignEntity: mocks.assignEntity }));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: mocks.getUniverseVersion }));

import type { LibraryDb } from './characters';
import { FakeDb, PNG_BYTES } from './test-support';

const { MAX_PROFILE_CHARACTERS, PROFILE_BUCKET } = await import('./characters');
const { importLibraryCharacter, saveEntityToLibrary, canSaveEntityToLibrary } = await import('./story-copy');

const USER = '11111111-1111-4111-8111-111111111111';
const OTHER = '22222222-2222-4222-8222-222222222222';
const STORY = '33333333-3333-4333-8333-333333333333';
const CHAR = '44444444-4444-4444-8444-444444444444';
const ENTITY = '55555555-5555-4555-8555-555555555555';
const UNIVERSE = '66666666-6666-4666-8666-666666666666';

const SCHEMA = {
  entity_types: {
    character: {
      label: 'Character',
      character_like: true,
      fields: [
        { key: 'description', label: 'Description', type: 'text' },
        { key: 'backstory', label: 'Backstory', type: 'number' },
        { key: 'stamina', label: 'Stamina', type: 'number' },
      ],
    },
    place: { label: 'Place', character_like: false, fields: [] },
  },
};

function setup(opts: { universe: boolean } = { universe: true }) {
  const fake = new FakeDb();
  const db = fake as unknown as LibraryDb;
  fake.seed('stories', [
    { id: STORY, universe_id: opts.universe ? UNIVERSE : null, universe_version: opts.universe ? 1 : null },
  ]);
  mocks.getUniverseVersion.mockResolvedValue({ entitySchema: SCHEMA });
  fake.seed('profile_characters', [
    {
      id: CHAR,
      user_id: USER,
      name: 'Marlow Pike',
      data: { description: 'Lean', backstory: 'Sailor', notes: 'x' },
    },
  ]);
  return { fake, db };
}

beforeEach(() => {
  mocks.roles.clear();
  mocks.createEntity.mockReset();
  mocks.assignEntity.mockReset();
  mocks.createEntity.mockImplementation(async (_s: string, _u: string, input: { type: string }) => ({
    id: ENTITY,
    type: input.type,
  }));
});

describe('importLibraryCharacter', () => {
  it('owner import stays unclaimed and skips clashing or missing keys', async () => {
    mocks.roles.set(USER, 'owner');
    const { db } = setup();
    const result = await importLibraryCharacter({ db, service: db }, STORY, USER, CHAR);
    expect(mocks.createEntity).toHaveBeenCalledWith(STORY, USER, {
      type: 'character',
      name: 'Marlow Pike',
      data: { description: 'Lean' },
      controlledBy: null,
    });
    expect(mocks.assignEntity).not.toHaveBeenCalled();
    expect(result.copiedKeys).toEqual(['description']);
    expect(result.skippedKeys.map((s) => s.key).sort()).toEqual(['backstory', 'notes']);
    expect(result).not.toHaveProperty('notice');
  });

  it('F2: a player creates the entity already controlled by them and never calls assignEntity', async () => {
    mocks.roles.set(USER, 'player');
    const { db } = setup();
    const result = await importLibraryCharacter({ db, service: db }, STORY, USER, CHAR);
    expect(mocks.createEntity).toHaveBeenCalledWith(STORY, USER, {
      type: 'character',
      name: 'Marlow Pike',
      data: { description: 'Lean' },
      controlledBy: USER,
    });
    expect(mocks.assignEntity).not.toHaveBeenCalled();
    expect(result.entityId).toBe(ENTITY);
  });

  it('F2: a GM import stays unclaimed and never calls assignEntity', async () => {
    mocks.roles.set(USER, 'gm');
    const { db } = setup();
    await importLibraryCharacter({ db, service: db }, STORY, USER, CHAR);
    expect(mocks.createEntity.mock.calls[0]?.[2]).toMatchObject({ controlledBy: null });
    expect(mocks.assignEntity).not.toHaveBeenCalled();
  });

  it('refuses spectators and non-members', async () => {
    const { db } = setup();
    mocks.roles.set(USER, 'spectator');
    await expect(importLibraryCharacter({ db, service: db }, STORY, USER, CHAR)).rejects.toThrow(/owner, a GM or a player/);
    expect(mocks.createEntity).not.toHaveBeenCalled();
  });

  it('rejects a target type that is not character-like', async () => {
    mocks.roles.set(USER, 'owner');
    const { db } = setup();
    await expect(importLibraryCharacter({ db, service: db }, STORY, USER, CHAR, 'place')).rejects.toThrow(/does not hold characters/);
  });

  it('uses the free-form character type with every base key when the story has no universe', async () => {
    mocks.roles.set(USER, 'owner');
    const { db } = setup({ universe: false });
    const result = await importLibraryCharacter({ db, service: db }, STORY, USER, CHAR);
    expect(result.entityType).toBe('character');
    expect(result.copiedKeys.sort()).toEqual(['backstory', 'description', 'notes']);
  });

  it('copies images, refuses paths outside the character folder, and reports partial failures', async () => {
    mocks.roles.set(USER, 'owner');
    const { fake, db } = setup();
    const good = `${USER}/${CHAR}/a.png`;
    const missing = `${USER}/${CHAR}/gone.png`;
    const foreign = `99999999-9999-4999-8999-999999999999/${CHAR}/b.png`;
    fake.putObject(PROFILE_BUCKET, good, PNG_BYTES);
    fake.putObject(PROFILE_BUCKET, foreign, PNG_BYTES);
    fake.seed('profile_character_images', [
      { id: 'i1', character_id: CHAR, user_id: USER, storage_path: good },
      { id: 'i2', character_id: CHAR, user_id: USER, storage_path: missing },
      { id: 'i3', character_id: CHAR, user_id: USER, storage_path: foreign },
    ]);
    const result = await importLibraryCharacter({ db, service: db }, STORY, USER, CHAR);
    expect(result.imagesCopied).toBe(1);
    expect(result.imagesFailed).toHaveLength(2);
    expect(result.imagesFailed.some((m) => m.includes('outside the character folder'))).toBe(true);
    expect(fake.objectPaths('entity-reference-images')[0]?.startsWith(`${STORY}/${ENTITY}/`)).toBe(true);
    expect(fake.tables.entity_reference_images).toHaveLength(1);
  });

  it('skips library images over the 2 MB story limit', async () => {
    mocks.roles.set(USER, 'owner');
    const { fake, db } = setup();
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(PNG_BYTES);
    const path = `${USER}/${CHAR}/big.png`;
    fake.putObject(PROFILE_BUCKET, path, big);
    fake.seed('profile_character_images', [{ id: 'i1', character_id: CHAR, user_id: USER, storage_path: path }]);
    const result = await importLibraryCharacter({ db, service: db }, STORY, USER, CHAR);
    expect(result.imagesCopied).toBe(0);
    expect(result.imagesFailed[0]).toMatch(/2 MB/);
  });
});

describe('saveEntityToLibrary', () => {
  function seedEntity(
    fake: FakeDb,
    data: Record<string, unknown>,
    extra: { controlled_by?: string | null; type?: string } = {},
  ) {
    fake.seed('entities', [
      { id: ENTITY, story_id: STORY, type: extra.type ?? 'character', name: 'Ilse Varn', data, controlled_by: extra.controlled_by ?? null },
    ]);
  }

  it('copies the name and base text keys only, never other keys', async () => {
    mocks.roles.set(USER, 'player');
    const { fake, db } = setup();
    fake.tables.profile_characters = [];
    seedEntity(fake, { description: 'Tall', backstory: 12, stamina: 9, secret_plan: 'x' }, { controlled_by: USER });
    const result = await saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER);
    expect(result.copiedKeys).toEqual(['description']);
    expect(result.skippedKeys.map((s) => s.key)).toEqual(['backstory']);
    expect(fake.tables.profile_characters?.[0]).toMatchObject({ name: 'Ilse Varn', data: { description: 'Tall' } });
  });

  it('leaves the story entity and history untouched', async () => {
    mocks.roles.set(USER, 'owner');
    const { fake, db } = setup();
    seedEntity(fake, { description: 'Tall' });
    const before = JSON.stringify(fake.tables.entities);
    await saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER);
    expect(JSON.stringify(fake.tables.entities)).toBe(before);
    expect(fake.tables.entity_history ?? []).toHaveLength(0);
  });

  it('enforces the library cap', async () => {
    mocks.roles.set(USER, 'owner');
    const { fake, db } = setup();
    seedEntity(fake, { description: 'Tall' });
    fake.seed(
      'profile_characters',
      Array.from({ length: MAX_PROFILE_CHARACTERS }, (_, i) => ({ id: `c${i}`, user_id: USER, name: `N${i}`, data: {} })),
    );
    await expect(saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER)).rejects.toThrow(/full/);
  });

  it('saves at most 8 images and reports the extras', async () => {
    mocks.roles.set(USER, 'owner');
    const { fake, db } = setup();
    fake.tables.profile_characters = [];
    seedEntity(fake, {});
    const rows = Array.from({ length: 10 }, (_, i) => {
      const path = `${STORY}/${ENTITY}/img${i}.png`;
      fake.putObject('entity-reference-images', path, PNG_BYTES);
      return { id: `im${i}`, entity_id: ENTITY, story_id: STORY, storage_path: path, created_at: `2026-11-26T00:00:0${i}Z` };
    });
    fake.seed('entity_reference_images', rows);
    const result = await saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER);
    expect(result.imagesCopied).toBe(8);
    expect(result.imagesSkipped).toHaveLength(2);
    expect(fake.objectPaths(PROFILE_BUCKET)).toHaveLength(8);
  });

  it('dry run writes nothing', async () => {
    mocks.roles.set(USER, 'owner');
    const { fake, db } = setup();
    fake.tables.profile_characters = [];
    seedEntity(fake, { description: 'Tall' });
    const result = await saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER, { dryRun: true });
    expect(result.characterId).toBeNull();
    expect(result.copiedKeys).toEqual(['description']);
    expect(fake.tables.profile_characters).toHaveLength(0);
  });

  it('refuses non-members', async () => {
    const { fake, db } = setup();
    seedEntity(fake, {});
    await expect(saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER)).rejects.toThrow(/not a member/);
  });

  describe('F1: who may save', () => {
    async function save(role: string, controlledBy: string | null) {
      mocks.roles.set(USER, role);
      const { fake, db } = setup();
      fake.tables.profile_characters = [];
      seedEntity(fake, { description: 'Tall' }, { controlled_by: controlledBy });
      const attempt = saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER);
      return { attempt, fake };
    }

    it('allows the owner and a GM on any character', async () => {
      for (const role of ['owner', 'gm']) {
        mocks.roles.clear();
        const { attempt, fake } = await save(role, OTHER);
        await expect(attempt).resolves.toMatchObject({ name: 'Ilse Varn' });
        expect(fake.tables.profile_characters).toHaveLength(1);
      }
    });

    it('allows the player who controls the character', async () => {
      const { attempt, fake } = await save('player', USER);
      await expect(attempt).resolves.toMatchObject({ name: 'Ilse Varn' });
      expect(fake.tables.profile_characters).toHaveLength(1);
    });

    it('lets a player save a character another player controls or an unclaimed one', async () => {
      for (const controlled of [OTHER, null]) {
        const { attempt, fake } = await save('player', controlled);
        await expect(attempt).resolves.toMatchObject({ name: 'Ilse Varn' });
        expect(fake.tables.profile_characters).toHaveLength(1);
      }
    });

    it('lets a spectator save', async () => {
      const { attempt, fake } = await save('spectator', null);
      await expect(attempt).resolves.toMatchObject({ name: 'Ilse Varn' });
      expect(fake.tables.profile_characters).toHaveLength(1);
    });

    it('canSaveEntityToLibrary allows every member rank and refuses non-members', async () => {
      for (const role of ['owner', 'gm', 'player', 'spectator']) {
        mocks.roles.set(USER, role);
        expect(await canSaveEntityToLibrary(STORY, USER)).toBe(true);
      }
      mocks.roles.delete(USER);
      expect(await canSaveEntityToLibrary(STORY, USER)).toBe(false);
    });
  });

  describe('F5: character check without a universe', () => {
    it('refuses a non-character type when the story has no universe', async () => {
      mocks.roles.set(USER, 'owner');
      const { fake, db } = setup({ universe: false });
      fake.tables.profile_characters = [];
      seedEntity(fake, { description: 'Tall' }, { type: 'place' });
      await expect(saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER)).rejects.toThrow(
        /Only characters/,
      );
      expect(fake.tables.profile_characters).toHaveLength(0);
    });

    it('still accepts a character when the story has no universe', async () => {
      mocks.roles.set(USER, 'owner');
      const { fake, db } = setup({ universe: false });
      fake.tables.profile_characters = [];
      seedEntity(fake, { description: 'Tall' });
      await expect(
        saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER),
      ).resolves.toMatchObject({ copiedKeys: ['description'] });
    });
  });

  describe('F6: skipIfExists', () => {
    it('a rerun for the same owner and name adds no row and no objects', async () => {
      mocks.roles.set(USER, 'owner');
      const { fake, db } = setup();
      fake.tables.profile_characters = [];
      seedEntity(fake, { description: 'Tall' });
      const path = `${STORY}/${ENTITY}/img.png`;
      fake.putObject('entity-reference-images', path, PNG_BYTES);
      fake.seed('entity_reference_images', [
        { id: 'im1', entity_id: ENTITY, story_id: STORY, storage_path: path, created_at: '2026-11-26T00:00:00Z' },
      ]);
      const deps = { db, libraryDb: db, service: db };
      const first = await saveEntityToLibrary(deps, STORY, ENTITY, USER, { skipIfExists: true });
      expect(first.alreadyInLibrary).toBe(false);
      expect(first.imagesCopied).toBe(1);
      const second = await saveEntityToLibrary(deps, STORY, ENTITY, USER, { skipIfExists: true });
      expect(second.alreadyInLibrary).toBe(true);
      expect(second.characterId).toBe(first.characterId);
      expect(second.imagesCopied).toBe(0);
      expect(fake.tables.profile_characters).toHaveLength(1);
      expect(fake.objectPaths(PROFILE_BUCKET)).toHaveLength(1);
      expect(fake.tables.profile_character_images).toHaveLength(1);
    });

    it('does not skip a same-named character that belongs to another user', async () => {
      mocks.roles.set(USER, 'owner');
      const { fake, db } = setup();
      fake.tables.profile_characters = [{ id: 'cx', user_id: OTHER, name: 'Ilse Varn', data: {} }];
      seedEntity(fake, {});
      const result = await saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER, { skipIfExists: true });
      expect(result.alreadyInLibrary).toBe(false);
      expect(fake.tables.profile_characters).toHaveLength(2);
    });

    it('without the option a rerun still adds a row (the in-app button keeps its behaviour)', async () => {
      mocks.roles.set(USER, 'owner');
      const { fake, db } = setup();
      fake.tables.profile_characters = [];
      seedEntity(fake, {});
      const deps = { db, libraryDb: db, service: db };
      await saveEntityToLibrary(deps, STORY, ENTITY, USER);
      await saveEntityToLibrary(deps, STORY, ENTITY, USER);
      expect(fake.tables.profile_characters).toHaveLength(2);
    });

    it('a dry run reports an existing name without writing', async () => {
      mocks.roles.set(USER, 'owner');
      const { fake, db } = setup();
      fake.tables.profile_characters = [{ id: 'cx', user_id: USER, name: 'Ilse Varn', data: {} }];
      seedEntity(fake, {});
      const result = await saveEntityToLibrary({ db, libraryDb: db, service: db }, STORY, ENTITY, USER, {
        dryRun: true,
        skipIfExists: true,
      });
      expect(result.alreadyInLibrary).toBe(true);
      expect(result.characterId).toBe('cx');
      expect(fake.tables.profile_characters).toHaveLength(1);
    });
  });
});
