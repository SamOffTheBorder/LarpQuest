import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ owner: 'owner-1' as string | null, key: 'owner-key', videoKey: 'video-key',
  generate: vi.fn(), payers: [] as unknown[][], keys: [] as string[], hiddenAt: null as string | null, columns: [] as string[], updates: [] as unknown[] }));
vi.mock('@/inngest/client', () => ({ inngest: { createFunction: (_config: unknown, handler: unknown) => handler } }));
vi.mock('@/lib/ai/media-gateway', () => ({ generateVideo: state.generate }));
vi.mock('@/lib/ai/api-key', () => ({ resolveUserApiKey: async (id: string) => { state.keys.push(id); return { key: state.key }; },
  resolveStoryApiKey: async () => ({ key: 'gm-key' }) }));
vi.mock('@/lib/ai/spend', () => ({ createBudgetGuard: (...args: unknown[]) => { state.payers.push(['budget', ...args]); return {}; } }));
vi.mock('@/lib/ai/usage', () => ({ createUsageRecorder: (...args: unknown[]) => { state.payers.push(['usage', ...args]); return {}; } }));
vi.mock('@/lib/env', () => ({ serverEnv: () => ({ VIDEO_PROVIDER_API_KEY: state.videoKey }) }));
vi.mock('@/lib/supabase/server', () => ({ createServiceRoleClient: () => ({
  from: (table: string) => {
    const builder = { select: (columns: string) => { state.columns.push(columns); return builder; },
      eq: () => builder, limit: () => builder, update: (values: unknown) => { state.updates.push(values); return builder; },
      single: async () => ({ error: null, data: table === 'chapter_videos' ? { chapter_id: 'c1', story_id: 's1' }
        : table === 'stories' ? { owner_id: state.owner, model_config: {} }
        : table === 'chapters' ? { prose: '**GM note:** SYNTHETIC_SECRET\n\nA public scene.', hidden_at: state.hiddenAt }
        : { storage_path: 's1/c1/image.png', prompt: 'LEGACY_SECRET' } }),
    }; return builder;
  }, storage: { from: () => ({ download: async () => ({ data: new Blob(['image'], { type: 'image/png' }), error: null }),
    upload: async () => ({ error: null }) }) },
}) }));
const { generateChapterVideo } = await import('./generate-chapter-video');
const run = () => (generateChapterVideo as unknown as (args: unknown) => Promise<void>)({
  event: { data: { chapterVideoId: 'v1' } }, step: { run: async (_name: string, fn: () => unknown) => fn() },
});
beforeEach(() => { state.hiddenAt = null; state.owner = 'owner-1'; state.key = 'owner-key'; state.videoKey = 'video-key';
  state.payers.length = 0; state.keys.length = 0; state.columns.length = 0; state.updates.length = 0;
  state.generate.mockReset().mockResolvedValue({ videoBytes: new Uint8Array([1]), contentType: 'video/mp4' }); });
it('projects video prose, never reuses the illustration prompt, and charges the current owner', async () => {
  state.owner = 'new-owner';
  await run();
  expect(state.generate).toHaveBeenCalledTimes(1);
  expect(state.generate.mock.calls[0]?.[1].prompt).toBe('A public scene.');
  expect(state.generate.mock.calls[0]?.[0]).toMatchObject({ openRouterApiKey: 'owner-key', videoProviderApiKey: 'video-key' });
  expect(state.keys).toEqual(['new-owner']);
  expect(state.payers).toEqual([['usage', 's1', 'new-owner'], ['budget', 's1', 'new-owner']]);
  expect(state.columns).not.toContain('prompt');
});
it.each(['owner', 'owner key', 'video key'])('refuses a missing %s before a provider call', async (kind) => {
  if (kind === 'owner') state.owner = null;
  if (kind === 'owner key') state.key = '';
  if (kind === 'video key') state.videoKey = '';
  await expect(run()).rejects.toThrow(/requires/i);
  expect(state.generate).not.toHaveBeenCalled();
  expect(state.updates).toContainEqual(expect.objectContaining({ status: 'failed' }));
});
it('sends nothing for a hidden chapter and settles the row as failed without throwing', async () => {
  state.hiddenAt = '2026-11-24T00:00:00Z';
  await expect(run()).resolves.toBeUndefined();
  expect(state.generate).not.toHaveBeenCalled();
  expect(state.keys).toEqual([]);
  expect(state.updates).toContainEqual(expect.objectContaining({ status: 'failed', error: expect.stringMatching(/hidden/i) }));
  expect(state.updates).not.toContainEqual(expect.objectContaining({ status: 'complete' }));
});
