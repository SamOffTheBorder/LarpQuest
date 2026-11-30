import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(), requireRole: vi.fn(), getStory: vi.fn(), listEntities: vi.fn(),
  listCast: vi.fn(), createClient: vi.fn(), eq: vi.fn(), select: vi.fn(), maybeSingle: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ requireUserForApi: mocks.requireUser }));
vi.mock('@/lib/engine/membership', () => ({ requireRole: mocks.requireRole }));
vi.mock('@/lib/engine/stories', () => ({ getStory: mocks.getStory }));
vi.mock('@/lib/engine/entities', () => ({ listEntities: mocks.listEntities }));
vi.mock('@/lib/voice-lab/cast-repo', () => ({ voiceCastRepo: { listCastEntityIds: mocks.listCast } }));
vi.mock('@/lib/supabase/server', () => ({ createClient: mocks.createClient }));

import { GET } from './route';
import { startVoiceLabRender } from '@/lib/voice-lab-render';

const CHAPTER_ID = '11111111-1111-4111-8111-111111111111';

describe('speaker tags snapshot to render request', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    mocks.requireUser.mockResolvedValue({ id: 'user-1' });
    mocks.requireRole.mockResolvedValue(undefined);
    mocks.getStory.mockResolvedValue({ title: 'Story' });
    mocks.listEntities.mockResolvedValue([]);
    mocks.listCast.mockResolvedValue([]);
    mocks.eq.mockReturnValue({ eq: mocks.eq, maybeSingle: mocks.maybeSingle });
    mocks.select.mockReturnValue({ eq: mocks.eq });
    mocks.createClient.mockResolvedValue({ from: () => ({ select: mocks.select }) });
  });

  it('carries the authorized chapter tags through snapshot and sidecar request with exact prose', async () => {
    const tags = { prose_sha256: 'digest', tags: [{ line_index: 1, speaker: 'Ben' }] };
    mocks.maybeSingle.mockResolvedValue({ data: { speaker_tags: tags }, error: null });
    const markdown = '\n"Hello," said Ada.\n';
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.startsWith('/api/')) {
        return GET(new Request(`http://localhost${url}`), { params: Promise.resolve({ storyId: 'story-1' }) });
      }
      if (url.endsWith('/sync')) return new Response('{}');
      expect(url).toBe('http://localhost:8000/storyforge-render');
      expect(JSON.parse(String(init?.body))).toMatchObject({ chapter_id: CHAPTER_ID, story_id: 'story-1', markdown, speaker_tags: tags });
      return new Response(JSON.stringify({ id: 'job', status: 'queued' }), { status: 202 });
    });
    vi.stubGlobal('fetch', fetchMock);
    await startVoiceLabRender(CHAPTER_ID, markdown, 'story-1');
    expect(mocks.requireRole).toHaveBeenCalledWith('story-1', 'user-1', ['owner', 'gm']);
    expect(mocks.eq).toHaveBeenCalledWith('story_id', 'story-1');
    expect(mocks.eq).toHaveBeenCalledWith('id', CHAPTER_ID);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('ignores a chapterId that is not a uuid instead of failing the snapshot', async () => {
    const response = await GET(new Request('http://localhost/?chapterId=not-a-uuid'), { params: Promise.resolve({ storyId: 'story-1' }) });
    expect(response.status).toBe(200);
    expect(mocks.eq).not.toHaveBeenCalledWith('id', 'not-a-uuid');
    expect(await response.json()).toMatchObject({ speakerTags: null });
  });

  it('does not disclose tags without a user', async () => {
    mocks.requireUser.mockResolvedValue(null);
    const response = await GET(new Request(`http://localhost/?chapterId=${CHAPTER_ID}`), { params: Promise.resolve({ storyId: 'story-1' }) });
    expect(response.status).toBe(401);
    expect(mocks.createClient).not.toHaveBeenCalled();
  });
});
