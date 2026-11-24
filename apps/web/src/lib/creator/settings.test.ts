import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { InsufficientRoleError, NotAMemberError } from '@/lib/engine/membership';

type Member = { role: string; creator_settings: unknown };

const state = vi.hoisted(() => ({
  profiles: new Map<string, { creator_enabled: boolean }>(),
  members: new Map<string, { role: string; creator_settings: unknown }>(),
  rpcCalls: 0,
}));

const key = (storyId: string, userId: string) => `${storyId}:${userId}`;

vi.mock('server-only', () => ({}));

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const filters: Record<string, string> = {};
    const at = (name: string) => filters[name] ?? '';
    const builder = {
      select() {
        return builder;
      },
      eq(column: string, value: string) {
        filters[column] = value;
        return builder;
      },
      async maybeSingle() {
        if (table === 'profiles') return { data: state.profiles.get(at('id')) ?? null, error: null };
        return { data: state.members.get(key(at('story_id'), at('user_id'))) ?? null, error: null };
      },
    };
    return builder;
  }

  // Emulates the SQL functions: one key replaced, role checked, outcome returned.
  function rpc(name: string, args: Record<string, unknown>) {
    state.rpcCalls += 1;
    const storyId = args.p_story_id as string;
    const actor = state.members.get(key(storyId, args.p_actor_id as string));
    if (actor === undefined) return Promise.resolve({ data: { outcome: 'not_member' }, error: null });
    if (name === 'set_creator_member_plugins') {
      actor.creator_settings = { ...(actor.creator_settings as object), plugins: args.p_plugins };
      return Promise.resolve({ data: { outcome: 'ok' }, error: null });
    }
    if (!['owner', 'gm'].includes(actor.role)) {
      return Promise.resolve({ data: { outcome: 'refused_role' }, error: null });
    }
    const target = state.members.get(key(storyId, args.p_member_id as string));
    if (target === undefined) return Promise.resolve({ data: { outcome: 'not_member' }, error: null });
    target.creator_settings = { ...(target.creator_settings as object), approved: args.p_approved };
    return Promise.resolve({ data: { outcome: 'ok' }, error: null });
  }

  return { createServiceRoleClient: () => ({ from, rpc }) };
});

import { creatorPluginSlugs } from './registry';
import {
  CreatorSettingsValidationError,
  getCreatorAccess,
  getCreatorSettings,
  parseCreatorSettings,
  saveCreatorApprovals,
  saveOwnPluginSettings,
} from './settings';

const STORY = 's1';

function seed(userId: string, role: string, settings: unknown = {}, flag = true) {
  state.profiles.set(userId, { creator_enabled: flag });
  state.members.set(key(STORY, userId), { role, creator_settings: settings });
}

const member = (userId: string): Member => state.members.get(key(STORY, userId)) as Member;

const ALL_ON = {
  plugins: {
    viewer_links: { enabled: true },
    viewer_polls: { enabled: true },
    stream_overlay: { enabled: true },
  },
  approved: { viewer_links: true, viewer_polls: true, stream_overlay: true },
};

beforeEach(() => {
  state.profiles.clear();
  state.members.clear();
  state.rpcCalls = 0;
});

describe('parseCreatorSettings', () => {
  it('fills defaults when the column is an empty object', () => {
    const parsed = parseCreatorSettings({});
    expect(parsed.ok).toBe(true);
    expect(parsed.settings.plugins.viewer_links).toEqual({ enabled: false });
    expect(parsed.settings.plugins.viewer_polls).toEqual({
      enabled: false,
      requireSignIn: false,
      defaultDurationSeconds: 60,
    });
    expect(parsed.settings.approved).toEqual({ viewer_links: false, viewer_polls: false, stream_overlay: false });
  });

  it.each([
    ['unknown top-level key', { extra: 1 }],
    ['unknown slug', { plugins: { twitch: { enabled: true } } }],
    ['unknown plugin key', { plugins: { viewer_links: { enabled: true, nope: 1 } } }],
    ['wrong type', { plugins: { viewer_polls: { enabled: 'yes' } } }],
    ['duration out of range', { plugins: { viewer_polls: { defaultDurationSeconds: 5 } } }],
    ['non-boolean approval', { approved: { viewer_links: 'yes' } }],
    ['not an object', 'text'],
  ])('reports a malformed stored value (%s) and turns everything off', (_label, raw) => {
    const parsed = parseCreatorSettings(raw);
    expect(parsed.ok).toBe(false);
    expect(Object.values(parsed.settings.plugins).every((p) => p.enabled === false)).toBe(true);
    expect(Object.values(parsed.settings.approved).every((a) => a === false)).toBe(true);
  });

  it('keeps stored values over defaults', () => {
    const parsed = parseCreatorSettings({
      plugins: { viewer_polls: { enabled: true, defaultDurationSeconds: 120 } },
      approved: { viewer_polls: true },
    });
    expect(parsed.settings.plugins.viewer_polls).toEqual({
      enabled: true,
      requireSignIn: false,
      defaultDurationSeconds: 120,
    });
    expect(parsed.settings.approved.viewer_polls).toBe(true);
  });
});

describe('saveOwnPluginSettings', () => {
  it.each([
    ['unknown slug', { twitch: { enabled: true } }],
    ['unknown key', { viewer_links: { enabled: true, extra: 1 } }],
    ['wrong type', { viewer_links: { enabled: 'on' } }],
    ['duration below range', { viewer_polls: { enabled: true, defaultDurationSeconds: 14 } }],
    ['duration above range', { viewer_polls: { enabled: true, defaultDurationSeconds: 1801 } }],
  ])('rejects %s with no write', async (_label, plugins) => {
    seed('u1', 'player');
    await expect(saveOwnPluginSettings(STORY, 'u1', plugins)).rejects.toBeInstanceOf(CreatorSettingsValidationError);
    expect(state.rpcCalls).toBe(0);
    expect(member('u1').creator_settings).toEqual({});
  });

  it('accepts the duration bounds', async () => {
    seed('u1', 'player');
    await saveOwnPluginSettings(STORY, 'u1', { viewer_polls: { enabled: true, defaultDurationSeconds: 15 } });
    await saveOwnPluginSettings(STORY, 'u1', { viewer_polls: { enabled: true, defaultDurationSeconds: 1800 } });
    expect(state.rpcCalls).toBe(2);
  });

  it('cannot change approved', async () => {
    seed('u1', 'player', { approved: { viewer_links: true } });
    await saveOwnPluginSettings(STORY, 'u1', { viewer_links: { enabled: true } });
    expect(member('u1').creator_settings).toEqual({
      approved: { viewer_links: true },
      plugins: { viewer_links: { enabled: true } },
    });
    await expect(
      saveOwnPluginSettings(STORY, 'u1', { approved: { viewer_links: true } }),
    ).rejects.toBeInstanceOf(CreatorSettingsValidationError);
  });

  it('a non-member cannot write anything', async () => {
    await expect(saveOwnPluginSettings(STORY, 'ghost', { viewer_links: { enabled: true } })).rejects.toBeInstanceOf(
      NotAMemberError,
    );
    expect(state.members.size).toBe(0);
  });
});

describe('saveCreatorApprovals', () => {
  it('lets the owner and a GM approve any member including themselves, without touching plugins', async () => {
    seed('owner', 'owner');
    seed('gm', 'gm');
    seed('p1', 'player', { plugins: { viewer_links: { enabled: true } } });
    await saveCreatorApprovals(STORY, 'owner', 'p1', { viewer_links: true });
    await saveCreatorApprovals(STORY, 'gm', 'gm', { viewer_links: true });
    await saveCreatorApprovals(STORY, 'owner', 'owner', { viewer_links: true });
    expect(member('p1').creator_settings).toEqual({
      plugins: { viewer_links: { enabled: true } },
      approved: { viewer_links: true },
    });
    expect(member('gm').creator_settings).toEqual({ approved: { viewer_links: true } });
  });

  it.each(['player', 'spectator'])('refuses a %s', async (role) => {
    seed('actor', role);
    seed('p1', 'player');
    await expect(saveCreatorApprovals(STORY, 'actor', 'p1', { viewer_links: true })).rejects.toBeInstanceOf(
      InsufficientRoleError,
    );
    expect(member('p1').creator_settings).toEqual({});
  });

  it('refuses a non-member actor and a non-member target', async () => {
    seed('owner', 'owner');
    await expect(saveCreatorApprovals(STORY, 'ghost', 'owner', { viewer_links: true })).rejects.toBeInstanceOf(
      NotAMemberError,
    );
    await expect(saveCreatorApprovals(STORY, 'owner', 'ghost', { viewer_links: true })).rejects.toBeInstanceOf(
      NotAMemberError,
    );
  });

  it.each([
    ['unknown slug', { twitch: true }],
    ['non-boolean', { viewer_links: 'yes' }],
    ['plugins key', { plugins: {} }],
  ])('rejects %s with no write', async (_label, approved) => {
    seed('owner', 'owner');
    await expect(saveCreatorApprovals(STORY, 'owner', 'owner', approved)).rejects.toBeInstanceOf(
      CreatorSettingsValidationError,
    );
    expect(state.rpcCalls).toBe(0);
  });
});

describe('getCreatorSettings', () => {
  it('returns null for a non-member and reports a malformed value without throwing', async () => {
    expect(await getCreatorSettings(STORY, 'ghost')).toBeNull();
    seed('u1', 'player', { plugins: { twitch: { enabled: true } } });
    const result = await getCreatorSettings(STORY, 'u1');
    expect(result?.ok).toBe(false);
    expect(result?.role).toBe('player');
  });
});

describe('getCreatorAccess', () => {
  const reasonsOf = async (userId: string, slug: string) => {
    const access = await getCreatorAccess(STORY, userId, slug);
    return access.allowed ? [] : access.reasons;
  };

  it('allows a player with everything on', async () => {
    seed('u1', 'player', ALL_ON);
    expect(await getCreatorAccess(STORY, 'u1', 'stream_overlay')).toEqual({ allowed: true });
  });

  it.each(['owner', 'gm'])('allows a %s', async (role) => {
    seed('u1', role, ALL_ON);
    expect(await getCreatorAccess(STORY, 'u1', 'viewer_polls')).toEqual({ allowed: true });
  });

  it('account_flag_off', async () => {
    seed('u1', 'player', ALL_ON, false);
    expect(await reasonsOf('u1', 'viewer_links')).toEqual([{ code: 'account_flag_off' }]);
  });

  it('account_flag_off when there is no profile row', async () => {
    state.members.set(key(STORY, 'u1'), { role: 'player', creator_settings: ALL_ON });
    expect(await reasonsOf('u1', 'viewer_links')).toEqual([{ code: 'account_flag_off' }]);
  });

  it('not_a_member', async () => {
    state.profiles.set('u1', { creator_enabled: true });
    expect(await reasonsOf('u1', 'viewer_links')).toEqual([{ code: 'not_a_member' }]);
  });

  it('spectator', async () => {
    seed('u1', 'spectator', ALL_ON);
    expect(await reasonsOf('u1', 'viewer_links')).toEqual([{ code: 'spectator' }]);
  });

  it('malformed_settings', async () => {
    seed('u1', 'player', { plugins: { twitch: { enabled: true } } });
    const reasons = await reasonsOf('u1', 'viewer_links');
    expect(reasons).toContainEqual({ code: 'malformed_settings' });
    expect(reasons).toContainEqual({ code: 'not_enabled', slug: 'viewer_links' });
  });

  it('unknown_plugin', async () => {
    seed('u1', 'player', ALL_ON);
    expect(await reasonsOf('u1', 'twitch')).toEqual([{ code: 'unknown_plugin' }]);
  });

  it('not_enabled', async () => {
    seed('u1', 'player', { ...ALL_ON, plugins: { viewer_links: { enabled: false } } });
    expect(await reasonsOf('u1', 'viewer_links')).toEqual([{ code: 'not_enabled', slug: 'viewer_links' }]);
  });

  it('not_approved', async () => {
    seed('u1', 'player', { ...ALL_ON, approved: { viewer_links: false } });
    expect(await reasonsOf('u1', 'viewer_links')).toEqual([{ code: 'not_approved', slug: 'viewer_links' }]);
  });

  it('dependency_missing when the dependency is not enabled', async () => {
    seed('u1', 'player', { ...ALL_ON, plugins: { ...ALL_ON.plugins, viewer_links: { enabled: false } } });
    expect(await reasonsOf('u1', 'viewer_polls')).toEqual([{ code: 'dependency_missing', slug: 'viewer_links' }]);
  });

  it('refuses stream_overlay when viewer_polls is not approved', async () => {
    seed('u1', 'player', { ...ALL_ON, approved: { ...ALL_ON.approved, viewer_polls: false } });
    expect(await reasonsOf('u1', 'stream_overlay')).toEqual([{ code: 'dependency_missing', slug: 'viewer_polls' }]);
  });

  it('a transitive dependency failure surfaces through the chain', async () => {
    seed('u1', 'player', { ...ALL_ON, approved: { ...ALL_ON.approved, viewer_links: false } });
    expect(await reasonsOf('u1', 'stream_overlay')).toEqual([{ code: 'dependency_missing', slug: 'viewer_polls' }]);
  });
});

describe('registry boundary', () => {
  function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const full = join(dir, entry.name);
      return entry.isDirectory() ? walk(full) : [full];
    });
  }

  it('no file under src/lib/creator or src/app other than registry.ts contains a plugin slug literal', () => {
    const slugs = creatorPluginSlugs();
    expect(slugs.length).toBeGreaterThan(0);
    const offenders: string[] = [];
    for (const file of [...walk(__dirname), ...walk(join(__dirname, '..', '..', 'app'))]) {
      if (!/\.(ts|tsx)$/.test(file) || file === join(__dirname, 'registry.ts') || /\.test\.tsx?$/.test(file)) continue;
      const text = readFileSync(file, 'utf8');
      for (const slug of slugs) {
        if (new RegExp(`['"\`]${slug}['"\`]`).test(text)) offenders.push(`${file}: ${slug}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the detector would catch a slug literal in a condition', () => {
    const slug = creatorPluginSlugs()[0] as string;
    const pattern = new RegExp(`['"\`]${slug}['"\`]`);
    expect(pattern.test(`if (x === '${slug}') {}`)).toBe(true);
    expect(pattern.test(`switch (s) { case "${slug}": break; }`)).toBe(true);
    expect(pattern.test('const ok = true;')).toBe(false);
  });
});
