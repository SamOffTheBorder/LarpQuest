export const VOICE_LAB_MODE_KEY = 'storyforge.voice-lab-render-mode';

export type VoiceLabRenderMode = 'off' | 'manual' | 'auto';

/** Decision D4: manual by default when the browser has no stored choice. */
export const DEFAULT_VOICE_LAB_RENDER_MODE: VoiceLabRenderMode = 'manual';

export function getVoiceLabRenderMode(): VoiceLabRenderMode {
  if (typeof window === 'undefined') return DEFAULT_VOICE_LAB_RENDER_MODE;
  let value: string | null = null;
  try { value = window.localStorage.getItem(VOICE_LAB_MODE_KEY); } catch { /* storage blocked: use the default */ }
  return value === 'off' || value === 'manual' || value === 'auto' ? value : DEFAULT_VOICE_LAB_RENDER_MODE;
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
    snapshotResponse = await fetch(`/api/stories/${encodeURIComponent(storyId)}/voice-lab/snapshot`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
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

export const VOICE_LAB_READY_MESSAGE = 'storyforge:voice-lab-ready';
export const VOICE_LAB_REFRESH_MESSAGE = 'storyforge:voice-lab-refresh';

/** True only for a ready message from the embedded Voice Lab origin, from the expected frame window, for this story. */
export function isVoiceLabReadyMessage(
  event: { origin: string; source: unknown; data: unknown },
  expected: { origin: string; source: unknown; storyId: string },
): boolean {
  if (event.origin !== expected.origin || event.source == null || event.source !== expected.source) return false;
  const data = event.data as { type?: unknown; storyId?: unknown } | null;
  return !!data && data.type === VOICE_LAB_READY_MESSAGE && data.storyId === expected.storyId;
}

/** Tell the embedded frame to reload its roster. Never uses a wildcard target origin. */
export function postVoiceLabRefresh(
  target: { postMessage: (message: unknown, targetOrigin: string) => void } | null | undefined,
  origin: string,
  storyId: string,
): boolean {
  if (!target || !origin || origin === '*') return false;
  target.postMessage({ type: VOICE_LAB_REFRESH_MESSAGE, storyId }, origin);
  return true;
}

export const VOICE_LAB_PAUSE_MESSAGE = 'storyforge:voice-lab-pause';

/** Tell the embedded frame to pause any playing audio (the host is being hidden). Never uses a wildcard target origin. */
export function postVoiceLabPause(
  target: { postMessage: (message: unknown, targetOrigin: string) => void } | null | undefined,
  origin: string,
  storyId: string,
): boolean {
  if (!target || !origin || origin === '*') return false;
  target.postMessage({ type: VOICE_LAB_PAUSE_MESSAGE, storyId }, origin);
  return true;
}

/**
 * Decides whether a ready message should trigger a refresh. At most one refresh per gate (one gate per iframe load),
 * and only once the roster is synced, so a refresh can never lead to another ready-driven refresh.
 */
export function createReadyRefreshGate(): { onReady: (synced: boolean) => boolean } {
  let used = false;
  return {
    onReady(synced: boolean): boolean {
      if (used || !synced) return false;
      used = true;
      return true;
    },
  };
}
