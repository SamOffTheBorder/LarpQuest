export const VOICE_LAB_MODE_KEY = 'storyforge.voice-lab-render-mode';

export type VoiceLabRenderMode = 'off' | 'manual' | 'auto';

export function getVoiceLabRenderMode(): VoiceLabRenderMode {
  if (typeof window === 'undefined') return 'off';
  const value = window.localStorage.getItem(VOICE_LAB_MODE_KEY);
  return value === 'manual' || value === 'auto' ? value : 'off';
}

export function setVoiceLabRenderMode(mode: VoiceLabRenderMode): void {
  window.localStorage.setItem(VOICE_LAB_MODE_KEY, mode);
  window.dispatchEvent(new Event('voice-lab-render-mode-changed'));
}

export type VoiceLabRenderJob = {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  processed: number;
  completed: number;
  failed: number;
  total: number;
  error: string | null;
};

type VoiceLabStorySnapshot = {
  storyId: string;
  title: string;
  syncedAt: string;
  characters: Array<{
    entityId: string;
    name: string;
    description?: string;
    type: string;
    updatedAt: string;
  }>;
};

async function responseError(response: Response, fallback: string): Promise<Error> {
  try {
    const payload = await response.json() as { detail?: unknown; error?: unknown };
    const detail = payload.detail ?? payload.error;
    if (typeof detail === 'string' && detail.length > 0) return new Error(`${fallback}: ${detail}`);
    if (detail !== undefined) return new Error(`${fallback}: ${JSON.stringify(detail)}`);
  } catch {
    // Keep the friendly fallback when the service returned non-JSON output.
  }
  return new Error(fallback);
}

/** Sync the authorized StoryForge roster into the local Voice Lab service. */
export async function syncVoiceLabStory(storyId: string): Promise<void> {
  let snapshotResponse: Response;
  try {
    snapshotResponse = await fetch(`/api/stories/${encodeURIComponent(storyId)}/voice-lab/snapshot`, { cache: 'no-store' });
  } catch {
    throw new Error('Voice Lab is unavailable. Start the Voice Lab launcher, then try again.');
  }
  if (!snapshotResponse.ok) throw await responseError(snapshotResponse, 'Unable to read the authorized story roster.');
  const snapshot = await snapshotResponse.json() as VoiceLabStorySnapshot;
  let syncResponse: Response;
  try {
    syncResponse = await fetch(`http://localhost:8000/storyforge/stories/${encodeURIComponent(storyId)}/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        story_id: snapshot.storyId,
        title: snapshot.title,
        synced_at: snapshot.syncedAt,
        characters: snapshot.characters.map((character) => ({
          entity_id: character.entityId,
          name: character.name,
          description: character.description,
          type: character.type,
          updated_at: character.updatedAt,
        })),
      }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Error('Voice Lab is unavailable. Start the Voice Lab launcher, then try again.');
  }
  if (!syncResponse.ok) throw await responseError(syncResponse, 'Voice Lab roster synchronization failed.');
}

export async function startVoiceLabRender(chapterId: string, markdown: string, storyId?: string, chapterLabel?: string): Promise<VoiceLabRenderJob> {
  if (storyId) await syncVoiceLabStory(storyId);
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch('http://localhost:8000/storyforge-render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chapter_id: chapterId, markdown, ...(storyId ? { story_id: storyId } : {}), ...(chapterLabel ? { chapter_label: chapterLabel } : {}) }),
      signal: controller.signal,
    });
    if (!response.ok) throw await responseError(response, 'Voice Lab rejected the render request.');
    return response.json() as Promise<VoiceLabRenderJob>;
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') {
      throw new Error('Voice Lab did not respond. Start it, then try again.');
    }
    if (cause instanceof TypeError) {
      throw new Error('Voice Lab is unavailable. Start the Voice Lab launcher, then try again.');
    }
    if (cause instanceof Error && cause.message !== 'Failed to fetch') throw cause;
    throw new Error('Voice Lab is unavailable. Start the Voice Lab launcher, then try again.');
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function getVoiceLabRenderStatus(jobId: string): Promise<VoiceLabRenderJob> {
  const response = await fetch(`http://localhost:8000/storyforge-render/${encodeURIComponent(jobId)}`, { cache: 'no-store' });
  if (!response.ok) throw new Error('Voice Lab render status unavailable.');
  return response.json() as Promise<VoiceLabRenderJob>;
}
