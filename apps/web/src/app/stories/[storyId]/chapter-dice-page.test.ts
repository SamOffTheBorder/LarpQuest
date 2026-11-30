import { createElement, Fragment } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => createElement(Fragment, null, children) }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); }, redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); } }));
const diceState = vi.hoisted(() => ({ enabled: true }));
vi.mock('@/lib/engine/dice-switch', () => ({ getStoryDiceEnabled: async () => diceState.enabled }));
vi.mock('./chapter-images', () => ({ ChapterImages: () => null }));
vi.mock('./chapter-images-data', () => ({ loadChapterImages: async () => new Map(), imagesStartOpen: () => false }));
vi.mock('./story-context', () => ({
  getRequestUser: async () => ({ id: 'user' }),
  getRequestStory: async () => ({ title: 'Story', status: 'active', currentTurn: 2 }),
  getRequestRole: async () => 'player',
}));
vi.mock('@/lib/engine/chapters', () => ({ listChapters: async () => [1, 2].map(n => ({ id: `c${n}`, turnId: `t${n}`, turnNumber: n, prose: `Prose ${n}`, rolledBackAt: null, hiddenAt: null, extractionStatus: 'complete', generationDurationMs: null })), listChapterRelevantEntityIds: async () => new Map() }));
vi.mock('@/lib/engine/entities', () => ({ listEntities: async () => [] }));
vi.mock('@/lib/engine/membership', () => ({ isOwner: async () => false, listMembers: async () => [] }));
vi.mock('@/lib/engine/stories', () => ({ getStory: async () => ({ title: 'Story', status: 'active', currentTurn: 2 }), StoryNotFoundError: class extends Error {} }));
vi.mock('@/lib/engine/turns', () => ({ getLiveTurn: async () => null, listSubmissionsForTurn: async () => [] }));
vi.mock('@/lib/engine/usage-summary', () => ({ getStoryCostUsd: async () => 0 }));
vi.mock('@/lib/engine/profiles', () => ({ getCreatorEnabled: async () => false }));
vi.mock('@/lib/ai/deployment-preflight', () => ({ buildDeploymentPreflight: () => ({}) }));
vi.mock('@/lib/turn-prefs/get-preferences', () => ({ getServerTurnPrefs: async () => ({}) }));
vi.mock('./chapter-dice-data', () => ({ loadChapterDiceData: async ({ chapters }: { chapters: { id: string }[] }) => new Map(chapters.filter((c) => c.id === 'c1').map((c) => [c.id, [{ id: 'r', kind: 'hidden', events: [] }]])) }));
vi.mock('./dice-panel-data', () => ({ loadDicePanelData: vi.fn() }));
vi.mock('./creator-visibility', () => ({ showCreatorPanel: () => false }));
vi.mock('./creator-panel-data', () => ({ loadCreatorPanelData: vi.fn() }));
vi.mock('./chapter-reader', () => ({ ChapterReader: ({ children }: { children: React.ReactNode }) => createElement(Fragment, null, children) }));
vi.mock('./chapter-nav', () => ({ ChapterNav: () => null }));
vi.mock('./chapter-edit-panel', () => ({ ChapterEditPanel: () => null }));
vi.mock('./hide-chapter-button', () => ({ HideChapterButton: () => null }));
vi.mock('./rollback-button', () => ({ RollbackButton: () => null }));
vi.mock('./archive-chapter-button', () => ({ ArchiveChapterButton: () => null }));
vi.mock('./archive-button', () => ({ ArchiveButton: () => null }));
vi.mock('./delete-story-button', () => ({ DeleteStoryButton: () => null }));
vi.mock('./deployment-preflight-badge', () => ({ DeploymentPreflightBadge: () => null }));
vi.mock('./turn-panel', () => ({ TurnPanel: () => null }));
vi.mock('./creator-panel', () => ({ CreatorPanel: () => null }));
vi.mock('./dice-controls', () => ({ DiceControls: () => null }));
vi.mock('./voice-lab-render-controls', () => ({ VoiceLabRenderButton: () => null }));
vi.mock('./chapter-quick-status', () => ({ ChapterQuickStatus: () => null }));
vi.mock('./report-chapter-button', () => ({ ReportChapterButton: () => null }));
vi.mock('@/components/chapter-prose', () => ({ ChapterProse: ({ children }: { children: React.ReactNode }) => createElement(Fragment, null, children) }));

import StoryPage from './page';
import ChaptersPage from './chapters/page';

const params = Promise.resolve({ storyId: 'story' });

it('renders a read-only log under only its chapter on the Chapters page', async () => {
  const html = renderToStaticMarkup(await ChaptersPage({ params, searchParams: Promise.resolve({}) }));
  const first = html.split('id="chapter-1"')[1]!;
  const second = html.split('id="chapter-2"')[1]!.split('id="chapter-1"')[0]!;
  expect(first).toContain('Roll log');
  expect(first).toContain('Hidden roll');
  expect(first).not.toMatch(/<form|<button|Override to/);
  expect(second).not.toContain('Roll log');
});

it('lists every chapter, newest first, and hides Add chapter from a player', async () => {
  const html = renderToStaticMarkup(await ChaptersPage({ params, searchParams: Promise.resolve({}) }));
  expect(html.indexOf('id="chapter-2"')).toBeGreaterThan(-1);
  expect(html.indexOf('id="chapter-2"')).toBeLessThan(html.indexOf('id="chapter-1"'));
  expect(html).not.toContain('Add chapter');
  expect(html).not.toContain('Archived Chapters');
});

it('shows only the latest chapter on the Play home, with a link to Chapters', async () => {
  const html = renderToStaticMarkup(await StoryPage({ params, searchParams: Promise.resolve({}) }));
  expect(html).toContain('id="chapter-2"');
  expect(html).not.toContain('id="chapter-1"');
  expect(html).toContain('All chapters');
});

it('sends an old search link on the Play home to the Chapters page', async () => {
  await expect(StoryPage({ params, searchParams: Promise.resolve({ q: 'dragon' }) })).rejects.toThrow('REDIRECT /stories/story/chapters?q=dragon');
});

it('hides the roll log when dice is off', async () => {
  diceState.enabled = false;
  try {
    const chapters = renderToStaticMarkup(await ChaptersPage({ params, searchParams: Promise.resolve({}) }));
    expect(chapters).not.toContain('Roll log');
    expect(chapters).not.toContain('Hidden roll');
    const home = renderToStaticMarkup(await StoryPage({ params, searchParams: Promise.resolve({}) }));
    expect(home).not.toContain('Roll log');
  } finally { diceState.enabled = true; }
});
