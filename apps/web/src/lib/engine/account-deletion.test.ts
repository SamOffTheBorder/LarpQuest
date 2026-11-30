import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeDb, PNG_BYTES } from '@/lib/profile/test-support';

const state = vi.hoisted(() => ({
  fake: null as unknown,
  deleted: [] as string[],
  objectsAtDelete: [] as string[][],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => state.fake,
}));

const { deleteAccount } = await import('@/lib/engine/account-deletion');

const USER = 'user-aaaa';
const OTHER = 'user-bbbb';

let fake: FakeDb & { auth?: unknown };

beforeEach(() => {
  fake = new FakeDb() as FakeDb & { auth?: unknown };
  fake.auth = {
    admin: {
      deleteUser: async (id: string) => {
        state.deleted.push(id);
        state.objectsAtDelete.push(fake.objectPaths('profile-character-images'));
        return { error: null };
      },
    },
  };
  state.fake = fake;
  state.deleted.length = 0;
  state.objectsAtDelete.length = 0;
});

describe('deleteAccount library cleanup', () => {
  it('removes the user\'s profile-character-images folder before deleting the user', async () => {
    fake.putObject('profile-character-images', `${USER}/char-1/a.png`, PNG_BYTES);
    fake.putObject('profile-character-images', `${USER}/char-1/b.png`, PNG_BYTES);
    fake.putObject('profile-character-images', `${USER}/char-2/c.png`, PNG_BYTES);
    fake.putObject('profile-character-images', `${OTHER}/char-9/z.png`, PNG_BYTES);

    await deleteAccount(USER);

    expect(state.deleted).toEqual([USER]);
    // Nothing of the user's existed by the time deleteUser ran.
    expect(state.objectsAtDelete[0]).toEqual([`${OTHER}/char-9/z.png`]);
    expect(fake.objectPaths('profile-character-images').filter((p) => p.startsWith(`${USER}/`))).toEqual([]);
  });

  it('leaves the account in place when image removal fails', async () => {
    fake.putObject('profile-character-images', `${USER}/char-1/a.png`, PNG_BYTES);
    const bucket = fake.storage.from('profile-character-images');
    fake.storage.from = () => ({ ...bucket, list: (async () => ({ data: null, error: { message: 'list down' } })) as unknown as typeof bucket.list });

    await expect(deleteAccount(USER)).rejects.toThrow(/profile character images/);
    expect(state.deleted).toEqual([]);
  });
});
