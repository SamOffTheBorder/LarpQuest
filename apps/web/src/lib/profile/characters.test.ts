import { describe, expect, it } from 'vitest';

import {
  MAX_PROFILE_CHARACTERS,
  MAX_PROFILE_IMAGES,
  MAX_PROFILE_IMAGE_BYTES,
  PROFILE_BUCKET,
  ProfileLibraryLimitError,
  addProfileCharacterImage,
  createProfileCharacter,
  deleteProfileCharacter,
  listProfileCharacters,
  parseBaseFields,
  removeProfileCharacterImage,
  updateProfileCharacter,
  type LibraryDb,
} from './characters';
import { MAX_REFERENCE_IMAGE_BYTES } from '@/lib/engine/character-refs';
import { FakeDb, PNG_BYTES } from './test-support';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

function setup() {
  const fake = new FakeDb();
  return { fake, db: fake as unknown as LibraryDb };
}

describe('parseBaseFields', () => {
  it('keeps base keys, trims, and drops blanks', () => {
    expect(parseBaseFields({ description: '  A tall archer ', notes: '   ' })).toEqual({
      description: 'A tall archer',
    });
  });

  it('rejects keys that are not base character fields', () => {
    expect(() => parseBaseFields({ description: 'x', stamina: 'high' })).toThrow();
  });

  it('rejects non-string values', () => {
    expect(() => parseBaseFields({ description: 5 })).toThrow();
  });
});

describe('library CRUD', () => {
  it('creates, lists, edits the name and fields, and deletes', async () => {
    const { db } = setup();
    const created = await createProfileCharacter(db, ALICE, { name: 'Brindle Fox', data: { backstory: 'Raised at sea.' } });
    expect(created.name).toBe('Brindle Fox');

    await updateProfileCharacter(db, ALICE, created.id, {
      name: 'Brindle Marsh',
      data: { backstory: 'Raised inland.', appearance: 'Freckled' },
    });
    const listed = await listProfileCharacters(db, ALICE);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.name).toBe('Brindle Marsh');
    expect(listed[0]?.data).toEqual({ backstory: 'Raised inland.', appearance: 'Freckled' });

    await deleteProfileCharacter(db, ALICE, created.id);
    expect(await listProfileCharacters(db, ALICE)).toEqual([]);
  });

  it('requires a name', async () => {
    const { db } = setup();
    await expect(createProfileCharacter(db, ALICE, { name: '   ', data: {} })).rejects.toThrow();
  });

  it('does not list or edit another user\'s characters', async () => {
    const { db } = setup();
    const mine = await createProfileCharacter(db, ALICE, { name: 'Mine', data: {} });
    expect(await listProfileCharacters(db, BOB)).toEqual([]);
    await expect(updateProfileCharacter(db, BOB, mine.id, { name: 'Stolen', data: {} })).rejects.toThrow(/not found/i);
    await expect(deleteProfileCharacter(db, BOB, mine.id)).rejects.toThrow(/not found/i);
  });

  it('enforces the character cap', async () => {
    const { fake, db } = setup();
    fake.seed(
      'profile_characters',
      Array.from({ length: MAX_PROFILE_CHARACTERS }, (_, i) => ({ id: `c${i}`, user_id: ALICE, name: `N${i}`, data: {} })),
    );
    await expect(createProfileCharacter(db, ALICE, { name: 'One more', data: {} })).rejects.toBeInstanceOf(
      ProfileLibraryLimitError,
    );
    // Another user is unaffected.
    await expect(createProfileCharacter(db, BOB, { name: 'Fine', data: {} })).resolves.toBeDefined();
  });
});

describe('library images', () => {
  it('stores images under <user>/<character>/ and lists them', async () => {
    const { fake, db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    const image = await addProfileCharacterImage(db, ALICE, c.id, PNG_BYTES);
    expect(image.storagePath.startsWith(`${ALICE}/${c.id}/`)).toBe(true);
    expect(image.storagePath.endsWith('.png')).toBe(true);
    expect(fake.objectPaths(PROFILE_BUCKET)).toEqual([image.storagePath]);
    expect((await listProfileCharacters(db, ALICE))[0]?.images).toHaveLength(1);
  });

  it('rejects non-images, empty files and oversize files', async () => {
    const { db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    await expect(addProfileCharacterImage(db, ALICE, c.id, new Uint8Array([1, 2, 3]))).rejects.toThrow(/PNG, JPEG or WebP/);
    await expect(addProfileCharacterImage(db, ALICE, c.id, new Uint8Array())).rejects.toThrow(/empty/);
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(PNG_BYTES);
    await expect(addProfileCharacterImage(db, ALICE, c.id, big)).rejects.toThrow(/2 MB/);
  });

  it('F3: accepts exactly 2 MB, and the limit fits under the 3 MB server-action body limit', async () => {
    const { db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    const exact = new Uint8Array(2 * 1024 * 1024);
    exact.set(PNG_BYTES);
    await expect(addProfileCharacterImage(db, ALICE, c.id, exact)).resolves.toMatchObject({ characterId: c.id });
    const ACTION_BODY_LIMIT = 3 * 1024 * 1024; // next.config.ts serverActions.bodySizeLimit '3mb'
    expect(MAX_PROFILE_IMAGE_BYTES).toBeLessThan(ACTION_BODY_LIMIT);
    expect(MAX_PROFILE_IMAGE_BYTES).toBe(MAX_REFERENCE_IMAGE_BYTES);
  });

  it('enforces the per-character image cap', async () => {
    const { db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    for (let i = 0; i < MAX_PROFILE_IMAGES; i += 1) await addProfileCharacterImage(db, ALICE, c.id, PNG_BYTES);
    await expect(addProfileCharacterImage(db, ALICE, c.id, PNG_BYTES)).rejects.toBeInstanceOf(ProfileLibraryLimitError);
  });

  it('cleans up the object when the row insert fails', async () => {
    const { fake, db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    fake.failInsert.profile_character_images = 'boom';
    await expect(addProfileCharacterImage(db, ALICE, c.id, PNG_BYTES)).rejects.toThrow(/boom/);
    expect(fake.objectPaths(PROFILE_BUCKET)).toEqual([]);
  });

  it('refuses to add an image to another user\'s character', async () => {
    const { db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    await expect(addProfileCharacterImage(db, BOB, c.id, PNG_BYTES)).rejects.toThrow(/not found/i);
  });

  it('removes one image from storage and the table', async () => {
    const { fake, db } = setup();
    const c = await createProfileCharacter(db, ALICE, { name: 'Pic', data: {} });
    const keep = await addProfileCharacterImage(db, ALICE, c.id, PNG_BYTES);
    const drop = await addProfileCharacterImage(db, ALICE, c.id, PNG_BYTES);
    await removeProfileCharacterImage(db, ALICE, drop.id);
    expect(fake.objectPaths(PROFILE_BUCKET)).toEqual([keep.storagePath]);
    await expect(removeProfileCharacterImage(db, BOB, keep.id)).rejects.toThrow(/not found/i);
  });

  it('delete removes the storage objects, leaving other characters\' objects', async () => {
    const { fake, db } = setup();
    const a = await createProfileCharacter(db, ALICE, { name: 'A', data: {} });
    const b = await createProfileCharacter(db, ALICE, { name: 'B', data: {} });
    await addProfileCharacterImage(db, ALICE, a.id, PNG_BYTES);
    await addProfileCharacterImage(db, ALICE, a.id, PNG_BYTES);
    const kept = await addProfileCharacterImage(db, ALICE, b.id, PNG_BYTES);
    await deleteProfileCharacter(db, ALICE, a.id);
    expect(fake.objectPaths(PROFILE_BUCKET)).toEqual([kept.storagePath]);
  });
});
