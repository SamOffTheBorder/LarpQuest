import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  gm: true,
  reads: 0,
  rows: [] as Record<string, unknown>[],
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/engine/membership', () => ({
  requireRole: async () => {
    if (!h.gm) throw new Error('Only the story owner or GM may do this.');
  },
}));
vi.mock('@/lib/engine/profiles', () => ({
  getUsernames: async (ids: string[]) => new Map(ids.filter((id) => id === 'u-ann').map((id) => [id, 'Ann'])),
  fallbackName: (id: string) => `Player ${id.slice(0, 4)}`,
}));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            limit: async () => {
              h.reads += 1;
              return { data: h.rows, error: null };
            },
          }),
        }),
      }),
    }),
  }),
}));

const { listStoryPlanEdits, summarizePremiseEdit, summarizeArcPlanEdit } = await import('./story-plan-history');

beforeEach(() => {
  h.gm = true;
  h.reads = 0;
  h.rows = [];
});

describe('listStoryPlanEdits', () => {
  it('refuses a player before any read', async () => {
    h.gm = false;
    await expect(listStoryPlanEdits('s', 'u')).rejects.toThrow();
    expect(h.reads).toBe(0);
  });

  it('resolves names, keeps the beat-check source, and derives summaries', async () => {
    h.rows = [
      {
        id: '1', target: 'premise', source: 'gm', editor_id: 'u-ann', created_at: '2026-11-25T10:00:00Z',
        before_value: { title: 'T', tldr: 'Old', setting: 'Same' },
        after_value: { title: 'T', tldr: 'New', setting: 'Same' },
      },
      {
        id: '2', target: 'arc_plan', source: 'beat_check', editor_id: 'u-owner', created_at: '2026-11-25T09:00:00Z',
        before_value: [{ name: 'A', beats: [{ status: 'pending' }] }],
        after_value: [{ name: 'A', beats: [{ status: 'armed' }] }],
      },
    ];
    const edits = await listStoryPlanEdits('s', 'u');
    expect(h.reads).toBe(1);
    expect(edits.map((e) => e.id)).toEqual(['1', '2']);
    expect(edits[0]!.editorName).toBe('Ann');
    expect(edits[0]!.summary.sectionsChanged).toEqual(['tldr']);
    expect(edits[1]!.editorName).toBe('Player u-ow');
    expect(edits[1]!.source).toBe('beat_check');
    expect(edits[1]!.summary.beatStatusChanges).toEqual([
      { arcName: 'A', beatIndex: 0, from: 'pending', to: 'armed' },
    ]);
  });
});

describe('summaries', () => {
  it('premise: lists changed, added and removed section keys', () => {
    const s = summarizePremiseEdit({ tldr: 'a', setting: 'b' }, { tldr: 'a', setting: 'c', toneGuidance: 'd' });
    expect(s.sectionsChanged).toEqual(['setting', 'toneGuidance']);
    expect(summarizePremiseEdit(null, { tldr: 'x' }).sectionsChanged).toEqual(['tldr']);
  });

  it('arc plan: added, removed and changed arcs by name; unchanged arcs are not listed', () => {
    const before = [{ name: 'Keep', summary: 'k' }, { name: 'Gone', summary: 'g' }, { name: 'Edit', summary: 'one' }];
    const after = [{ name: 'Keep', summary: 'k' }, { name: 'New', summary: 'n' }, { name: 'Edit', summary: 'two' }];
    const s = summarizeArcPlanEdit(before, after);
    expect(s.arcsAdded).toEqual(['New']);
    expect(s.arcsRemoved).toEqual(['Gone']);
    expect(s.arcsChanged).toEqual(['Edit']);
    expect(s.beatStatusChanges).toEqual([]);
  });
});
