import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Reference image upload/list/delete against a fake database + fake Storage.
 * Invariants under test: upload/read match the existing membership-only
 * entity-edit permission (any member, not just a controlling player); delete
 * is restricted to the uploader or owner/gm; a non-member is rejected
 * everywhere.
 */

const state = vi.hoisted(() => ({
  members: new Map<string, string>(), // `${storyId}:${userId}` -> role
  images: new Map<string, Record<string, unknown>>(),
  removed: [] as string[],
  uploaded: [] as { path: string; contentType: string | undefined }[],
}));
const STORY = '11111111-1111-4111-8111-111111111111';
const ENTITY = '22222222-2222-4222-8222-222222222222';
const LOCATION = '33333333-3333-4333-8333-333333333333';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const filters: Record<string, unknown> = {};

    const builder = {
      select() {
        return builder;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        return builder;
      },
      order() {
        return builder;
      },
      async maybeSingle() {
        if (table === 'story_members') {
          const role = state.members.get(`${filters.story_id}:${filters.user_id}`);
          return { data: role !== undefined ? { role } : null, error: null };
        }
        if (table === 'entity_reference_images') {
          const row = state.images.get(filters.id as string);
          return { data: row ?? null, error: null };
        }
        if (table === 'entities') {
          const row = filters.story_id === STORY && filters.id === ENTITY ? { id: ENTITY, type: 'Character' }
            : filters.story_id === STORY && filters.id === LOCATION ? { id: LOCATION, type: 'location' } : null;
          const typeFilter = filters.type;
          const typed = row !== null && (typeFilter === undefined || row.type === typeFilter) ? row : null;
          return { data: typed, error: null };
        }
        return { data: null, error: null };
      },
      async then(resolve: (v: { data: unknown[]; error: null }) => void) {
        if (table === 'entity_reference_images') {
          const rows = Array.from(state.images.values()).filter(
            (row) => row.entity_id === filters.entity_id && (filters.story_id === undefined || row.story_id === filters.story_id),
          );
          resolve({ data: rows, error: null });
          return;
        }
        resolve({ data: [], error: null });
      },
      insert(values: Record<string, unknown>) {
        return {
          select() {
            return {
              async single() {
                const id = `image-${state.images.size + 1}`;
                const row = { id, ...values };
                state.images.set(id, row);
                return { data: row, error: null };
              },
            };
          },
        };
      },
      delete() {
        return {
          async eq(_column: string, value: unknown) {
            state.images.delete(value as string);
            return { error: null };
          },
        };
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      storage: {
        from: (_bucket: string) => ({
          async upload(path: string, _bytes: unknown, options?: { contentType?: string }) {
            state.uploaded.push({ path, contentType: options?.contentType });
            return { data: { path }, error: null };
          },
          async remove(paths: string[]) {
            state.removed.push(...paths);
            return { data: null, error: null };
          },
          async createSignedUrls(paths: string[]) {
            return { data: paths.map((path) => ({ signedUrl: `https://signed/${path}` })), error: null };
          },
        }),
      },
    }),
  };
});

const { uploadEntityImage, listEntityImages, deleteEntityImage, ReferenceImageDeleteForbiddenError } =
  await import('@/lib/engine/entity-images');

const OWNER = 'owner-1';
const GM = 'gm-1';
const UPLOADER = 'player-1';
const OTHER_PLAYER = 'player-2';
const NON_MEMBER = 'stranger-1';

beforeEach(() => {
  state.members.clear();
  state.images.clear();
  state.removed.length = 0;
  state.uploaded.length = 0;

  state.members.set(`${STORY}:${OWNER}`, 'owner');
  state.members.set(`${STORY}:${GM}`, 'gm');
  state.members.set(`${STORY}:${UPLOADER}`, 'player');
  state.members.set(`${STORY}:${OTHER_PLAYER}`, 'player');
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const FILE = { bytes: PNG };

describe('uploadEntityImage', () => {
  it('succeeds for any story member, including one who does not control the entity', async () => {
    const image = await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    expect(image.entityId).toBe(ENTITY);
    expect(image.uploadedBy).toBe(UPLOADER);
  });

  it('rejects a non-member', async () => {
    await expect(uploadEntityImage(ENTITY, STORY, NON_MEMBER, FILE)).rejects.toThrow();
  });

  it('rejects an entity id that is not a UUID, such as a path escape', async () => {
    await expect(uploadEntityImage('../other-story/x', STORY, UPLOADER, FILE)).rejects.toThrow(/character in this story/);
    expect(state.uploaded).toEqual([]);
  });

  it('rejects an entity that is not a character of this story', async () => {
    await expect(uploadEntityImage(LOCATION, STORY, UPLOADER, FILE)).rejects.toThrow(/character in this story/);
    expect(state.uploaded).toEqual([]);
  });

  it('rejects bytes that are not png, jpeg or webp, whatever the claim', async () => {
    const html = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    await expect(uploadEntityImage(ENTITY, STORY, UPLOADER, { bytes: html })).rejects.toThrow(/PNG, JPEG or WebP/);
    await expect(uploadEntityImage(ENTITY, STORY, UPLOADER, { bytes: new Uint8Array() })).rejects.toThrow(/empty/);
    expect(state.uploaded).toEqual([]);
  });

  it('takes the type and extension from the bytes', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
    await uploadEntityImage(ENTITY, STORY, UPLOADER, { bytes: jpeg });
    await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);
    expect(state.uploaded[0]!.contentType).toBe('image/jpeg');
    expect(state.uploaded[0]!.path).toMatch(new RegExp(`^${STORY}/${ENTITY}/[0-9a-f-]{36}\.jpg$`));
    expect(state.uploaded[1]!.contentType).toBe('image/png');
    expect(state.uploaded[1]!.path.endsWith('.png')).toBe(true);
  });

  it('rejects an image over 2 MB', async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(PNG);
    await expect(uploadEntityImage(ENTITY, STORY, UPLOADER, { bytes: big })).rejects.toThrow(/2 MB/);
  });
});

describe('listEntityImages', () => {
  it('returns images for any member', async () => {
    await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    const images = await listEntityImages(ENTITY, STORY, OTHER_PLAYER);

    expect(images).toHaveLength(1);
  });

  it('only lists rows of the given story', async () => {
    await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);
    state.images.set('stray', { id: 'stray', entity_id: ENTITY, story_id: '44444444-4444-4444-8444-444444444444', storage_path: 'x/y/z.png' });
    expect(await listEntityImages(ENTITY, STORY, OTHER_PLAYER)).toHaveLength(1);
  });

  it('rejects a non-member', async () => {
    await expect(listEntityImages(ENTITY, STORY, NON_MEMBER)).rejects.toThrow();
  });
});

describe('deleteEntityImage', () => {
  it('succeeds for the uploader', async () => {
    const image = await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    await deleteEntityImage(image.id, UPLOADER);

    expect(state.images.has(image.id)).toBe(false);
    expect(state.removed).toContain(image.storagePath);
  });

  it('succeeds for owner/gm on someone else\'s upload', async () => {
    const image = await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    await deleteEntityImage(image.id, GM);

    expect(state.images.has(image.id)).toBe(false);
  });

  it('is rejected for a different non-owner/gm member', async () => {
    const image = await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    await expect(deleteEntityImage(image.id, OTHER_PLAYER)).rejects.toThrow(
      ReferenceImageDeleteForbiddenError,
    );
    expect(state.images.has(image.id)).toBe(true);
  });
});
