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
}));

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
        return { data: null, error: null };
      },
      async then(resolve: (v: { data: unknown[]; error: null }) => void) {
        if (table === 'entity_reference_images') {
          const rows = Array.from(state.images.values()).filter(
            (row) => row.entity_id === filters.entity_id,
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
          async upload(path: string) {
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

const STORY = 'story-1';
const ENTITY = 'entity-1';
const OWNER = 'owner-1';
const GM = 'gm-1';
const UPLOADER = 'player-1';
const OTHER_PLAYER = 'player-2';
const NON_MEMBER = 'stranger-1';

beforeEach(() => {
  state.members.clear();
  state.images.clear();
  state.removed.length = 0;

  state.members.set(`${STORY}:${OWNER}`, 'owner');
  state.members.set(`${STORY}:${GM}`, 'gm');
  state.members.set(`${STORY}:${UPLOADER}`, 'player');
  state.members.set(`${STORY}:${OTHER_PLAYER}`, 'player');
});

const FILE = { bytes: new Uint8Array([1, 2, 3]), contentType: 'image/png', extension: 'png' };

describe('uploadEntityImage', () => {
  it('succeeds for any story member, including one who does not control the entity', async () => {
    const image = await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    expect(image.entityId).toBe(ENTITY);
    expect(image.uploadedBy).toBe(UPLOADER);
  });

  it('rejects a non-member', async () => {
    await expect(uploadEntityImage(ENTITY, STORY, NON_MEMBER, FILE)).rejects.toThrow();
  });
});

describe('listEntityImages', () => {
  it('returns images for any member', async () => {
    await uploadEntityImage(ENTITY, STORY, UPLOADER, FILE);

    const images = await listEntityImages(ENTITY, STORY, OTHER_PLAYER);

    expect(images).toHaveLength(1);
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
