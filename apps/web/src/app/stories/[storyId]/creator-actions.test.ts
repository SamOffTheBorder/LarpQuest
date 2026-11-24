import { beforeEach, describe, expect, it, vi } from 'vitest';

process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.OPENROUTER_API_KEY ??= 'platform-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const state = vi.hoisted(() => ({
  user: { id: 'signed-in-user' } as { id: string } | null,
  enabled: true,
  roleAllowed: true,
}));

const svc = vi.hoisted(() => ({
  saveOwnPluginSettings: vi.fn(),
  saveCreatorApprovals: vi.fn(),
  rotateLink: vi.fn(),
  revokeLink: vi.fn(),
  createPollDraft: vi.fn(),
  startPoll: vi.fn(),
  closePoll: vi.fn(),
  cancelPoll: vi.fn(),
  confirmPoll: vi.fn(),
}));

vi.mock('@/lib/engine/membership', async (original) => ({ ...(await original<typeof import('@/lib/engine/membership')>()), holdsRole: async () => state.roleAllowed }));
vi.mock('@/lib/engine/profiles', async (original) => ({ ...(await original<typeof import('@/lib/engine/profiles')>()), getCreatorEnabled: async () => state.enabled }));

vi.mock('@/lib/auth', () => ({
  requireUser: async () => {
    if (state.user === null) throw new Error('redirect: /sign-in');
    return state.user;
  },
}));

vi.mock('@/lib/creator/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/creator/settings')>()),
  saveOwnPluginSettings: svc.saveOwnPluginSettings,
  saveCreatorApprovals: svc.saveCreatorApprovals,
}));

vi.mock('@/lib/creator/links', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/creator/links')>()),
  rotateLink: svc.rotateLink,
  revokeLink: svc.revokeLink,
}));

vi.mock('@/lib/creator/polls', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/creator/polls')>()),
  createPollDraft: svc.createPollDraft,
  startPoll: svc.startPoll,
  closePoll: svc.closePoll,
  cancelPoll: svc.cancelPoll,
  confirmPoll: svc.confirmPoll,
}));

const actions = await import('@/app/stories/[storyId]/creator-actions');
const { CREATOR_PLUGINS } = await import('@/lib/creator/registry');
const { PollValidationError } = await import('@/lib/creator/polls');
const { InsufficientRoleError } = await import('@/lib/engine/membership');

const STORY = '11111111-1111-4111-8111-111111111111';
const POLL = '22222222-2222-4222-8222-222222222222';
const TURN = '33333333-3333-4333-8333-333333333333';
const ENTITY = '44444444-4444-4444-8444-444444444444';
const OTHER = '55555555-5555-4555-8555-555555555555';
const TOKEN = 'tok_SECRET_VALUE_1234567890';

function form(entries: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    for (const v of Array.isArray(value) ? value : [value]) fd.append(key, v);
  }
  return fd;
}

function settingsEntries(): Record<string, string> {
  const entries: Record<string, string> = { storyId: STORY };
  for (const plugin of CREATOR_PLUGINS) {
    entries[`${plugin.slug}.enabled`] = 'on';
    for (const [key, value] of Object.entries(plugin.defaults)) {
      if (typeof value === 'number') entries[`${plugin.slug}.${key}`] = '60';
    }
  }
  return entries;
}

beforeEach(() => {
  state.user = { id: 'signed-in-user' };
  state.enabled = true;
  state.roleAllowed = true;
  for (const fn of Object.values(svc)) fn.mockReset();
});

describe('creator story actions: identity', () => {
  it('uses the signed-in user as actor even if the form carries another id', async () => {
    svc.closePoll.mockResolvedValue({ outcome: 'success' });
    await expect(
      actions.closePollAction(form({ storyId: STORY, pollId: POLL, userId: OTHER })),
    ).resolves.toMatchObject({ status: 'error' });
    expect(svc.closePoll).not.toHaveBeenCalled();

    await actions.closePollAction(form({ storyId: STORY, pollId: POLL }));
    expect(svc.closePoll).toHaveBeenCalledWith(STORY, 'signed-in-user', POLL);
  });

  it('refuses when signed out and calls no service', async () => {
    state.user = null;
    await expect(actions.closePollAction(form({ storyId: STORY, pollId: POLL }))).rejects.toThrow('redirect');
    await expect(actions.rotateLinkAction(form({ storyId: STORY, kind: 'viewer' }))).rejects.toThrow('redirect');
    for (const fn of Object.values(svc)) expect(fn).not.toHaveBeenCalled();
  });
});

describe('creator story actions: input checks', () => {
  it('rejects malformed ids and extra fields before any service call', async () => {
    const bad = [
      actions.closePollAction(form({ storyId: 'nope', pollId: POLL })),
      actions.cancelPollAction(form({ storyId: STORY, pollId: 'x' })),
      actions.rotateLinkAction(form({ storyId: STORY, kind: 'admin' })),
      actions.revokeLinkAction(form({ storyId: STORY, kind: 'viewer', role: 'owner' })),
      actions.confirmPollAction(form({ storyId: STORY, pollId: POLL, optionId: 'bad id' })),
      actions.saveApprovalsAction(form({ storyId: STORY, memberId: 'zzz' })),
      actions.saveOwnSettingsAction(form({ ...settingsEntries(), creatorId: OTHER })),
      actions.createAndStartPollAction(
        form({ storyId: STORY, turnId: TURN, entityId: ENTITY, title: 't', option: ['a', 'b'], extra: '1' }),
      ),
    ];
    for (const result of await Promise.all(bad)) expect(result).toMatchObject({ status: 'error' });
    for (const fn of Object.values(svc)) expect(fn).not.toHaveBeenCalled();
  });
});

describe('creator story actions: approvals versus own settings', () => {
  it('own settings call only the own-settings service', async () => {
    svc.saveOwnPluginSettings.mockResolvedValue(undefined);
    const result = await actions.saveOwnSettingsAction(form(settingsEntries()));
    expect(result.status).toBe('ok');
    expect(svc.saveOwnPluginSettings).toHaveBeenCalledWith(STORY, 'signed-in-user', expect.any(Object));
    expect(svc.saveCreatorApprovals).not.toHaveBeenCalled();
  });

  it('approvals call only the approval service, with the signed-in user as actor', async () => {
    svc.saveCreatorApprovals.mockResolvedValue(undefined);
    const entries: Record<string, string> = { storyId: STORY, memberId: OTHER };
    for (const plugin of CREATOR_PLUGINS) entries[`approved.${plugin.slug}`] = 'on';
    const result = await actions.saveApprovalsAction(form(entries));
    expect(result.status).toBe('ok');
    expect(svc.saveCreatorApprovals).toHaveBeenCalledWith(STORY, 'signed-in-user', OTHER, expect.any(Object));
    expect(svc.saveOwnPluginSettings).not.toHaveBeenCalled();
  });

  it('maps a role refusal to a fixed message', async () => {
    svc.saveCreatorApprovals.mockRejectedValue(new InsufficientRoleError(STORY, 'u', ['owner']));
    const entries: Record<string, string> = { storyId: STORY, memberId: OTHER };
    const result = await actions.saveApprovalsAction(form(entries));
    expect(result).toEqual({ status: 'error', message: 'Your role in this story does not allow that.' });
  });
});

describe('creator story actions: links', () => {
  it('returns the one-time path only on creation and calls rotate with the actor', async () => {
    svc.rotateLink.mockResolvedValue({ outcome: 'success', token: TOKEN });
    const result = await actions.rotateLinkAction(form({ storyId: STORY, kind: 'overlay' }));
    expect(svc.rotateLink).toHaveBeenCalledWith(STORY, 'signed-in-user', 'overlay');
    expect(result).toMatchObject({ status: 'created', kind: 'overlay' });
    expect(JSON.stringify(result)).toContain(TOKEN);
  });

  it('never returns the token in a refusal or an error', async () => {
    svc.rotateLink.mockResolvedValueOnce({ outcome: 'refused_actor', token: TOKEN });
    const refused = await actions.rotateLinkAction(form({ storyId: STORY, kind: 'viewer' }));
    expect(refused).toEqual({ status: 'error', message: 'You cannot manage links in this story.' });

    svc.rotateLink.mockRejectedValueOnce(new Error(`boom ${TOKEN} relation "links" does not exist`));
    const failed = await actions.rotateLinkAction(form({ storyId: STORY, kind: 'viewer' }));
    expect(JSON.stringify(failed)).not.toContain(TOKEN);
    expect(JSON.stringify(failed)).not.toContain('relation');
    expect(failed.status).toBe('error');
  });

  it('switches a link off and maps outcomes', async () => {
    svc.revokeLink.mockResolvedValueOnce({ outcome: 'success' });
    expect(await actions.revokeLinkAction(form({ storyId: STORY, kind: 'viewer' }))).toMatchObject({ status: 'ok' });
    svc.revokeLink.mockResolvedValueOnce({ outcome: 'not_found' });
    expect(await actions.revokeLinkAction(form({ storyId: STORY, kind: 'viewer' }))).toEqual({
      status: 'error',
      message: 'There is no link to switch off.',
    });
  });
});

describe('creator story actions: polls', () => {
  it('creates a draft with trimmed non-blank options, then starts it', async () => {
    svc.createPollDraft.mockResolvedValue({ outcome: 'success', poll: { id: POLL } });
    svc.startPoll.mockResolvedValue({ outcome: 'success' });
    const result = await actions.createAndStartPollAction(
      form({
        storyId: STORY,
        turnId: TURN,
        entityId: ENTITY,
        title: 'Which way?',
        option: [' left ', 'right', '', ''],
        durationSeconds: '90',
      }),
    );
    expect(svc.createPollDraft).toHaveBeenCalledWith(STORY, 'signed-in-user', {
      turnId: TURN,
      entityId: ENTITY,
      title: 'Which way?',
      options: ['left', 'right'],
    });
    expect(svc.startPoll).toHaveBeenCalledWith(STORY, 'signed-in-user', POLL, { durationSeconds: 90 });
    expect(result).toMatchObject({ status: 'ok', pollId: POLL });
  });

  it('refuses to start on a locked turn with the turn-locked message', async () => {
    svc.createPollDraft.mockResolvedValue({ outcome: 'success', poll: { id: POLL } });
    svc.startPoll.mockResolvedValue({ outcome: 'refused_state' });
    const result = await actions.createAndStartPollAction(
      form({ storyId: STORY, turnId: TURN, entityId: ENTITY, title: 't', option: ['a', 'b'] }),
    );
    expect(result.status).toBe('error');
    expect(result.message).toContain('saved as a draft');
    expect(result.message).toContain('locked');
    expect(result.pollId).toBe(POLL);

    svc.startPoll.mockResolvedValue({ outcome: 'refused_state' });
    expect(await actions.startPollAction(form({ storyId: STORY, pollId: POLL }))).toMatchObject({
      status: 'error',
      message: expect.stringContaining('locked'),
    });
  });

  it('shows a fixed message for a draft the service rejects', async () => {
    svc.createPollDraft.mockRejectedValue(new PollValidationError(['constraint polls_title_check']));
    const result = await actions.createAndStartPollAction(
      form({ storyId: STORY, turnId: TURN, entityId: ENTITY, title: 't', option: ['a'] }),
    );
    expect(result.status).toBe('error');
    expect(result.message).not.toContain('constraint');
    expect(svc.startPoll).not.toHaveBeenCalled();
  });

  it('confirm passes the edited text and chosen option', async () => {
    svc.confirmPoll.mockResolvedValue({ outcome: 'success' });
    const result = await actions.confirmPollAction(
      form({ storyId: STORY, pollId: POLL, optionId: 'o_abc', content: 'Go left, carefully' }),
    );
    expect(result.status).toBe('ok');
    expect(svc.confirmPoll).toHaveBeenCalledWith(STORY, 'signed-in-user', POLL, {
      optionId: 'o_abc',
      content: 'Go left, carefully',
    });
  });

  it('a tie without a choice maps to the pick-an-option message', async () => {
    svc.confirmPoll.mockResolvedValue({ outcome: 'choice_required' });
    const result = await actions.confirmPollAction(form({ storyId: STORY, pollId: POLL }));
    expect(result).toEqual({ status: 'error', message: 'The vote was tied or empty. Pick one of the options to confirm.' });
  });

  it('maps an unknown outcome and an unknown error to the generic message', async () => {
    svc.cancelPoll.mockResolvedValueOnce({ outcome: 'something_new' });
    const unknown = await actions.cancelPollAction(form({ storyId: STORY, pollId: POLL }));
    expect(unknown.message).toBe('Something went wrong and nothing was changed. Try again in a moment.');
    svc.closePoll.mockRejectedValueOnce(new Error('pg: password authentication failed'));
    const failed = await actions.closePollAction(form({ storyId: STORY, pollId: POLL }));
    expect(failed.message).toBe('Something went wrong and nothing was changed. Try again in a moment.');
  });
});


describe('round 2 regressions', () => {
  it('omits blank confirmation text while retaining the selected option', async () => {
    svc.confirmPoll.mockResolvedValue({ outcome: 'success' });
    for (const content of ['', '   ']) {
      await actions.confirmPollAction(form({ storyId: STORY, pollId: POLL, optionId: 'o_abc', content }));
      expect(svc.confirmPoll).toHaveBeenLastCalledWith(STORY, 'signed-in-user', POLL, { optionId: 'o_abc' });
    }
  });
  it('treats repeated close and revoke as normal', async () => {
    svc.closePoll.mockResolvedValue({ outcome: 'repeat' });
    svc.revokeLink.mockResolvedValue({ outcome: 'repeat' });
    expect(await actions.closePollAction(form({ storyId: STORY, pollId: POLL }))).toMatchObject({ status: 'ok', message: expect.stringContaining('already closed') });
    expect(await actions.revokeLinkAction(form({ storyId: STORY, kind: 'viewer' }))).toMatchObject({ status: 'ok' });
  });
  it.each(['spectator', 'account off'])('refuses gated actions for %s but permits withdrawals', async (reason) => {
    state.enabled = reason !== 'account off';
    state.roleAllowed = reason !== 'spectator';
    const calls = [
      () => actions.saveOwnSettingsAction(form(settingsEntries())),
      () => actions.saveApprovalsAction(form({ storyId: STORY, memberId: OTHER })),
      () => actions.rotateLinkAction(form({ storyId: STORY, kind: 'viewer' })),
      () => actions.createAndStartPollAction(form({ storyId: STORY, turnId: TURN, entityId: ENTITY, title: 't', option: ['a', 'b'] })),
      () => actions.startPollAction(form({ storyId: STORY, pollId: POLL })),
      () => actions.closePollAction(form({ storyId: STORY, pollId: POLL })),
      () => actions.confirmPollAction(form({ storyId: STORY, pollId: POLL })),
    ];
    for (const call of calls) expect(await call()).toEqual({ status: 'error', message: 'Creator tools are not available.' });
    for (const fn of Object.values(svc)) expect(fn).not.toHaveBeenCalled();
    svc.revokeLink.mockResolvedValue({ outcome: 'success' });
    svc.cancelPoll.mockResolvedValue({ outcome: 'success' });
    expect((await actions.revokeLinkAction(form({ storyId: STORY, kind: 'viewer' }))).status).toBe('ok');
    expect((await actions.cancelPollAction(form({ storyId: STORY, pollId: POLL }))).status).toBe('ok');
  });
});
