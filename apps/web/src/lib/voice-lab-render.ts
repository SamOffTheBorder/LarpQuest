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
  speakerTags?: unknown;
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
export async function syncVoiceLabStory(storyId: string, chapterId?: string): Promise<unknown> {
  let snapshotResponse: Response;
  try {
    snapshotResponse = await fetch(`/api/stories/${encodeURIComponent(storyId)}/voice-lab/snapshot${chapterId ? `?chapterId=${encodeURIComponent(chapterId)}` : ''}`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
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
  return snapshot.speakerTags ?? null;
}

export async function startVoiceLabRender(chapterId: string, markdown: string, storyId?: string, chapterLabel?: string): Promise<VoiceLabRenderJob> {
  const speakerTags = storyId ? await syncVoiceLabStory(storyId, chapterId) : null;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch('http://localhost:8000/storyforge-render', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chapter_id: chapterId, markdown, speaker_tags: speakerTags, ...(storyId ? { story_id: storyId } : {}), ...(chapterLabel ? { chapter_label: chapterLabel } : {}) }),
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

export const VOICE_LAB_IMAGES_MESSAGE = 'storyforge:voice-lab-chapter-images';

export interface VoiceLabImagesPayload {
  chapters: Record<string, {
    images: Array<{ id: string; order: number; status: 'queued' | 'complete' | 'failed'; url: string | null }>;
    done: number;
    total: number;
    failed: number;
  }>;
}

/** Strict shape check for the chapter-images payload; returns a clean copy or null. Used by the host; the frame has its own copy. */
export function parseVoiceLabImagesPayload(value: unknown): VoiceLabImagesPayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rawChapters = (value as { chapters?: unknown }).chapters;
  if (!rawChapters || typeof rawChapters !== 'object' || Array.isArray(rawChapters)) return null;
  const chapters: VoiceLabImagesPayload['chapters'] = {};
  for (const [chapterId, raw] of Object.entries(rawChapters)) {
    const c = raw as { images?: unknown; done?: unknown; total?: unknown; failed?: unknown } | null;
    if (!c || !Array.isArray(c.images)) return null;
    const nums = [c.done, c.total, c.failed];
    if (!nums.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0)) return null;
    const images: VoiceLabImagesPayload['chapters'][string]['images'] = [];
    for (const img of c.images as unknown[]) {
      const i = img as { id?: unknown; order?: unknown; status?: unknown; url?: unknown } | null;
      if (!i || typeof i.id !== 'string' || typeof i.order !== 'number' || !Number.isInteger(i.order)) return null;
      if (i.status !== 'queued' && i.status !== 'complete' && i.status !== 'failed') return null;
      if (!(i.url === null || typeof i.url === 'string')) return null;
      images.push({ id: i.id, order: i.order, status: i.status, url: i.url });
    }
    chapters[chapterId] = { images, done: c.done as number, total: c.total as number, failed: c.failed as number };
  }
  return { chapters };
}

/** Send the latest image batches to the frame. Never uses a wildcard target origin; refuses a malformed payload. */
export function postVoiceLabImages(
  target: { postMessage: (message: unknown, targetOrigin: string) => void } | null | undefined,
  origin: string,
  storyId: string,
  payload: unknown,
): boolean {
  if (!target || !origin || origin === '*') return false;
  const parsed = parseVoiceLabImagesPayload(payload);
  if (!parsed) return false;
  target.postMessage({ type: VOICE_LAB_IMAGES_MESSAGE, storyId, chapters: parsed.chapters }, origin);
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

/** Fast poll while any image is queued; slow poll otherwise so batches started after the Voice Lab opened are found. */
export const IMAGE_POLL_FAST_MS = 4000;
export const IMAGE_POLL_IDLE_MS = 30_000;
/** The idle poll fetches freshly signed URLs; the host swaps them in once the kept ones near expiry (IMAGE_URL_KEEP_MS). */
export function nextImagePollDelay(anyQueued: boolean): number {
  return anyQueued ? IMAGE_POLL_FAST_MS : IMAGE_POLL_IDLE_MS;
}

/** The 50 min window assumes the server signs fresh URLs on every request (true today; revisit if signing is cached). */
/** Signed URLs last 1 h (chapter-images-data.ts); a kept URL is replaced once it is this old, well before expiry. */
export const IMAGE_URL_KEEP_MS = 50 * 60_000;

/** imageId -> the URL last sent to the frame and when it was first seen. */
export type KeptImageUrls = Map<string, { url: string; since: number }>;

/**
 * Each poll re-signs every image, and every signature differs, so the raw payload would change every poll. Keep an
 * image's earlier URL while it is complete, still the same image, and younger than IMAGE_URL_KEEP_MS. Returns a new
 * payload and the next kept map (images no longer present are dropped). Pure.
 */
const urlPath = (url: string): string => url.split('?')[0]!;

export function keepStableImageUrls(kept: KeptImageUrls, payload: VoiceLabImagesPayload, nowMs: number): { payload: VoiceLabImagesPayload; kept: KeptImageUrls } {
  const next: KeptImageUrls = new Map();
  const chapters: VoiceLabImagesPayload['chapters'] = {};
  for (const [chapterId, chapter] of Object.entries(payload.chapters)) {
    chapters[chapterId] = {
      ...chapter,
      images: chapter.images.map((image) => {
        if (image.status !== 'complete' || image.url === null) return image;
        const old = kept.get(image.id);
        const entry = old && nowMs - old.since < IMAGE_URL_KEEP_MS && urlPath(old.url) === urlPath(image.url) ? old : { url: image.url, since: nowMs };
        next.set(image.id, entry);
        return entry.url === image.url ? image : { ...image, url: entry.url };
      }),
    };
  }
  return { payload: { chapters }, kept: next };
}

/** Lets one async job run at a time; a call made while it is running is skipped (returns undefined). */
export function createInFlightGuard(): <T>(job: () => Promise<T>) => Promise<T | undefined> {
  let running = false;
  return async <T,>(job: () => Promise<T>): Promise<T | undefined> => {
    if (running) return undefined;
    running = true;
    try { return await job(); } finally { running = false; }
  };
}
