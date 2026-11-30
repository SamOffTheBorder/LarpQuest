import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';

const h = vi.hoisted(() => ({ owner: false, role: 'player', historyCalls: 0, historyFails: false }));

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('notFound');
  },
}));
vi.mock('next/link', () => ({
  default: (props: { href: string; children: unknown }) => createElement('a', { href: props.href }, props.children as never),
}));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'u1' }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({}) }));
vi.mock('@/lib/engine/membership', () => ({
  isOwner: async () => h.owner,
  listMembers: async () => [{ userId: 'u1', role: h.role }],
  assertMember: async () => {},
  requireRole: async () => {},
  holdsRole: async () => false,
}));
vi.mock('@/lib/engine/stories', () => ({
  StoryNotFoundError: class extends Error {},
  getStory: async () => ({ title: 'S', worldLedger: {}, universeId: null, universeVersion: null }),
}));
vi.mock('@/lib/engine/world-advisor', () => ({ listWorldAdvisorRequests: async () => [] }));
vi.mock('@/lib/engine/world-authoring', () => ({
  getArcPlan: async () => [],
  getArcPlanDraft: async () => null,
}));
vi.mock('@/lib/engine/story-plan-history', () => ({
  listStoryPlanEdits: async () => {
    h.historyCalls += 1;
    if (h.historyFails) throw new Error('history read failed');
    return [];
  },
}));
vi.mock('@/lib/engine/universes', () => ({ getUniverseVersion: async () => null }));
vi.mock('@/lib/ai/roles', () => ({ previewModel: () => '' }));
vi.mock('@/app/stories/[storyId]/world/world-advisor-panel', () => ({ WorldAdvisorPanel: () => null }));
vi.mock('@/app/stories/[storyId]/world/canon-fact-form', () => ({ CanonFactForm: () => null }));
vi.mock('@/app/stories/[storyId]/world/arc-plan', () => ({
  ArcPlanEditor: () => null,
  ArcPlanView: () => null,
  ArmedBeatsPanel: () => null,
}));
vi.mock('@/app/stories/[storyId]/world/schema-editor', () => ({ SchemaEditor: () => null }));
vi.mock('@/app/stories/[storyId]/world/premise-card', () => ({ PremiseCard: () => null }));
vi.mock('@/app/stories/[storyId]/world/premise-editor', () => ({ PremiseEditor: () => null }));

const { default: WorldPage } = await import('./page');
const { PlanHistory } = await import('./plan-history');

beforeEach(() => {
  h.owner = false;
  h.role = 'player';
  h.historyCalls = 0;
  h.historyFails = false;
});

describe('World page plan history', () => {
  it('does not call the history reader for a player', async () => {
    await WorldPage({ params: Promise.resolve({ storyId: 's' }) });
    expect(h.historyCalls).toBe(0);
  });

  it('calls it for a GM', async () => {
    h.role = 'gm';
    await WorldPage({ params: Promise.resolve({ storyId: 's' }) });
    expect(h.historyCalls).toBe(1);
  });

  it('calls it for the owner with a non-gm member role', async () => {
    h.owner = true;
    h.role = 'player';
    await WorldPage({ params: Promise.resolve({ storyId: 's' }) });
    expect(h.historyCalls).toBe(1);
  });

  it('still renders and shows a fallback when the history read rejects', async () => {
    h.role = 'gm';
    h.historyFails = true;
    const element = await WorldPage({ params: Promise.resolve({ storyId: 's' }) });
    expect(h.historyCalls).toBe(1);
    expect(renderToStaticMarkup(element)).toContain('History unavailable.');
  });

  it('does not show the fallback when the history read succeeds', async () => {
    h.role = 'gm';
    const element = await WorldPage({ params: Promise.resolve({ storyId: 's' }) });
    expect(h.historyCalls).toBe(1);
    expect(renderToStaticMarkup(element)).not.toContain('History unavailable.');
  });

  it('keeps the rest of the World tab when the history read rejects', async () => {
    h.role = 'gm';
    h.historyFails = true;
    const html = renderToStaticMarkup(await WorldPage({ params: Promise.resolve({ storyId: 's' }) }));
    expect(html).toContain('History unavailable.');
    expect(html).toContain('id="canon-plan"');
    expect(html).toContain('id="author"');
    expect(html).toContain('Consult the pinned universe');
  });
});

describe('PlanHistory component', () => {
  it('renders a collapsed entry with before/after and the beat-check label', () => {
    const html = renderToStaticMarkup(
      createElement(PlanHistory, {
        edits: [
          {
            id: '1',
            createdAt: '2026-11-25T10:00:00Z',
            target: 'arc_plan',
            source: 'beat_check',
            editorId: 'o',
            editorName: 'Owner',
            before: [{ name: 'A', summary: 's', beats: [{ status: 'pending', summary: 'b' }] }],
            after: [{ name: 'A', summary: 's', beats: [{ status: 'armed', summary: 'b' }] }],
            summary: {
              sectionsChanged: [],
              arcsAdded: [],
              arcsRemoved: [],
              arcsChanged: ['A'],
              beatStatusChanges: [{ arcName: 'A', beatIndex: 0, from: 'pending', to: 'armed' }],
            },
          },
        ],
      }),
    );
    expect(html).toContain('Beat check (automatic)');
    expect(html).toContain('Story plan');
    expect(html).toContain('<details');
    expect(html).not.toContain('<details open');
    expect(html).toContain('[pending]');
    expect(html).toContain('[armed]');
    expect(html).not.toContain('Owner');
  });
});
