import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  class InsufficientRoleError extends Error {}
  class StoryNotFoundError extends Error {}
  return { role: 'owner', enabled: true, InsufficientRoleError, StoryNotFoundError, read: vi.fn(), requireRole: vi.fn() };
});
vi.mock('next/link', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); } }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/ai/openrouter-models', () => ({ listFreeModels: async () => [] }));
vi.mock('@/lib/ai/ollama-models', () => ({ listLocalModels: async () => [] }));
vi.mock('@/lib/engine/membership', () => ({ InsufficientRoleError: mocks.InsufficientRoleError, requireRole: mocks.requireRole, isOwner: async () => false }));
vi.mock('@/lib/engine/dice-switch', () => ({ getStoryDiceEnabled: async () => mocks.enabled }));
vi.mock('./dice-switch', () => ({ DiceSwitch: ({ enabled }: { enabled: boolean }) => `SWITCH:${enabled}` }));
vi.mock('./archive-button', () => ({ ArchiveButton: () => null }));
vi.mock('./delete-story-button', () => ({ DeleteStoryButton: () => null }));
vi.mock('@/lib/engine/stories', () => ({ StoryNotFoundError: mocks.StoryNotFoundError, getStory: async () => ({ title: 'Story' }), getStoryDiceSettings: mocks.read, DICE_HIDDEN_AUDIENCES: ['first', 'second'] }));
vi.mock('./dice-settings', () => ({ DiceSettings: ({ settings, audiences }: { settings: unknown; audiences: string[] }) => JSON.stringify({ settings, audiences }) }));
vi.mock('./chapter-format-settings', () => ({ ChapterFormatSettings: () => null }));
vi.mock('./model-settings', () => ({ ModelSettings: () => null }));
vi.mock('./illustration-switch', () => ({ IllustrationSwitch: () => null }));
vi.mock('./play-rules', () => ({ PlayRules: () => null }));
vi.mock('./voice-lab-render-controls', () => ({ VoiceLabRenderSettings: () => null }));
vi.mock('./talkativeness-settings', () => ({ TalkativenessSettings: () => null }));
vi.mock('./story-title-form', () => ({ StoryTitleForm: () => null }));

import StorySettingsPage from './settings/page';
import { DICE_HIDDEN_AUDIENCES } from '@/lib/engine/stories';

describe('dice settings server page', () => {
  beforeEach(() => {
    mocks.requireRole.mockReset().mockImplementation(async (_story, _user, allowed: string[]) => {
      if (!allowed.includes(mocks.role)) throw new mocks.InsufficientRoleError();
    });
    mocks.read.mockReset();
    mocks.enabled = true;
  });
  it('shows the switch but not the dice settings card, and does not read dice settings, when off', async () => {
    mocks.enabled = false;
    const html = renderToStaticMarkup(await StorySettingsPage({ params: Promise.resolve({ storyId: 'story' }) }));
    expect(html).toContain('SWITCH:false');
    expect(html).not.toContain('hiddenAudience');
    expect(mocks.read).not.toHaveBeenCalled();
  });
  it.each(['owner', 'gm'])('loads effective settings for %s and re-reads after a refresh', async role => {
    mocks.role = role;
    mocks.read.mockResolvedValueOnce({ model: 'before', config: {}, readOnly: false, hiddenAudience: 'first' })
      .mockResolvedValueOnce({ model: 'after', config: { value: 7 }, readOnly: true, hiddenAudience: 'second' });
    const props = { params: Promise.resolve({ storyId: 'story' }) };
    const first = await StorySettingsPage(props);
    const second = await StorySettingsPage(props);
    expect(renderToStaticMarkup(first)).toContain('before');
    const refreshed = renderToStaticMarkup(second);
    expect(refreshed).toContain('after');
    expect(refreshed).toContain('second');
    expect(refreshed).toContain('7');
    expect(mocks.read).toHaveBeenCalledTimes(2);
    expect(mocks.requireRole).toHaveBeenCalledWith('story', 'user', ['owner', 'gm']);
  });
  it('passes the engine audiences to the form in order', async () => {
    mocks.role = 'owner';
    mocks.read.mockResolvedValue({ model: 'off', config: {}, readOnly: false, hiddenAudience: 'first' });
    const html = renderToStaticMarkup(await StorySettingsPage({ params: Promise.resolve({ storyId: 'story' }) }));
    expect(html).toContain(JSON.stringify([...DICE_HIDDEN_AUDIENCES]).replaceAll('"', '&quot;'));
  });
  it.each(['player', 'spectator'])('does not open the existing settings page to %s', async role => {
    mocks.role = role;
    await expect(StorySettingsPage({ params: Promise.resolve({ storyId: 'story' }) })).rejects.toThrow('NOT_FOUND');
    expect(mocks.read).not.toHaveBeenCalled();
  });
});
