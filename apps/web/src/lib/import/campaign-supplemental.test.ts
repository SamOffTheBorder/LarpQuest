import { beforeEach, expect, it, vi } from 'vitest';
import { syncCampaignSupplementalContent } from './campaign-supplemental';

const state = vi.hoisted(() => ({ documents: [] as { content: string; source_path: string }[] }));
vi.mock('@/lib/engine/membership', () => ({ isOwner: async () => true }));
vi.mock('@/lib/supabase/server', () => ({
  createServiceRoleClient: () => ({
    from: () => ({ upsert: async (documents: typeof state.documents) => { state.documents = documents; return { error: null }; } }),
  }),
}));
beforeEach(() => { state.documents = []; });

it('drops private blocks before persisting any source document, including direct supplemental sync', async () => {
  await syncCampaignSupplementalContent('owner', 'story', {
    sourceDocuments: {
      'rules/guide.md': '## Public\nKeep.\n\n## Plans (GM-private)\nSecret.',
      'canon-exceptions.md': '### #1 Public\nVisible.\n\n**GM-private:**\n\nSecret.',
    },
    imageAssets: [],
  });
  expect(state.documents).toHaveLength(1);
  expect(state.documents.map((document) => document.content).join('\n')).not.toMatch(/gm-private|secret/iu);
  expect(state.documents.map((document) => document.content).join('\n')).toContain('Keep.');
  expect(state.documents.map((document) => document.content).join('\n')).not.toContain('Visible.');
});

it('stores already-partitioned documents verbatim when asked, without the legacy private-name filter', async () => {
  await syncCampaignSupplementalContent('owner', 'story', {
    sourceDocuments: { 'notes/a.md': 'Mentions GM.md in passing.', 'canon-exceptions.md': 'Approved public text.' },
    imageAssets: [],
  }, { verbatimDocuments: true });
  expect(state.documents.map((document) => document.source_path)).toEqual(['canon-exceptions.md', 'notes/a.md']);
  expect(state.documents.find((document) => document.source_path === 'notes/a.md')?.content).toBe('Mentions GM.md in passing.');
});
