import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createInFlightGuard,
  getVoiceLabRenderMode,
  IMAGE_URL_KEEP_MS,
  keepStableImageUrls,
  parseVoiceLabImagesPayload,
  postVoiceLabImages,
  postVoiceLabPause,
  setVoiceLabRenderMode,
  startVoiceLabRender,
} from './voice-lab-render';

describe('postVoiceLabPause', () => {
  it('posts a story-scoped pause to the exact origin and refuses a wildcard or missing target', () => {
    const postMessage = vi.fn();
    expect(postVoiceLabPause({ postMessage }, 'http://localhost:5173', 's1')).toBe(true);
    expect(postMessage).toHaveBeenCalledWith({ type: 'storyforge:voice-lab-pause', storyId: 's1' }, 'http://localhost:5173');
    expect(postVoiceLabPause({ postMessage }, '*', 's1')).toBe(false);
    expect(postVoiceLabPause(null, 'http://localhost:5173', 's1')).toBe(false);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });
});

const storage = new Map<string, string>();

beforeEach(() => {
  storage.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    dispatchEvent: vi.fn(),
    setTimeout,
    clearTimeout,
  });
});

describe('Voice Lab local bridge', () => {
  it('defaults to manual and persists a GM browser choice locally', () => {
    expect(getVoiceLabRenderMode()).toBe('manual');
    setVoiceLabRenderMode('auto');
    expect(getVoiceLabRenderMode()).toBe('auto');
    setVoiceLabRenderMode('off');
    expect(getVoiceLabRenderMode()).toBe('off');
  });

  it('falls back to manual for an unknown stored value', () => {
    storage.set('storyforge.voice-lab-render-mode', 'garbage');
    expect(getVoiceLabRenderMode()).toBe('manual');
  });

  it('submits a manual render to the loopback sidecar', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: 'job-1', status: 'queued', processed: 0, completed: 0, failed: 0, total: 0, error: null,
    }), { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(startVoiceLabRender('chapter-1', 'A finished chapter.')).resolves.toMatchObject({ id: 'job-1' });
    expect(fetchMock).toHaveBeenCalledWith('http://localhost:8000/storyforge-render', expect.objectContaining({ method: 'POST' }));
  });

  it('reports an unavailable sidecar as recoverable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(startVoiceLabRender('chapter-1', 'A finished chapter.')).rejects.toThrow('Voice Lab is unavailable');
  });
});

describe('chapter images message', () => {
  const payload = { chapters: { c1: { images: [{ id: 'a', order: 0, status: 'complete', url: 'https://u/a' }], done: 1, total: 1, failed: 0 } } };
  it('posts a valid payload to the exact origin only', () => {
    const postMessage = vi.fn();
    expect(postVoiceLabImages({ postMessage }, 'http://localhost:5173', 's1', payload)).toBe(true);
    expect(postMessage).toHaveBeenCalledWith({ type: 'storyforge:voice-lab-chapter-images', storyId: 's1', chapters: payload.chapters }, 'http://localhost:5173');
  });
  it('refuses wildcard, missing target, empty origin and malformed payloads', () => {
    const postMessage = vi.fn();
    expect(postVoiceLabImages({ postMessage }, '*', 's1', payload)).toBe(false);
    expect(postVoiceLabImages({ postMessage }, '', 's1', payload)).toBe(false);
    expect(postVoiceLabImages(null, 'http://localhost:5173', 's1', payload)).toBe(false);
    expect(postVoiceLabImages({ postMessage }, 'http://localhost:5173', 's1', { chapters: { c1: { images: [{ id: 1 }], done: 0, total: 1, failed: 0 } } })).toBe(false);
    expect(parseVoiceLabImagesPayload({ chapters: { c1: { images: [], done: -1, total: 0, failed: 0 } } })).toBeNull();
    expect(parseVoiceLabImagesPayload(null)).toBeNull();
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe('nextImagePollDelay', () => {
  it('polls fast only while queued and slowly (well under the 1 h URL expiry) otherwise', async () => {
    const { nextImagePollDelay, IMAGE_POLL_FAST_MS, IMAGE_POLL_IDLE_MS } = await import('./voice-lab-render');
    expect(nextImagePollDelay(true)).toBe(IMAGE_POLL_FAST_MS);
    expect(nextImagePollDelay(false)).toBe(IMAGE_POLL_IDLE_MS);
    expect(IMAGE_POLL_IDLE_MS).toBeGreaterThan(IMAGE_POLL_FAST_MS);
    expect(IMAGE_POLL_IDLE_MS).toBeLessThan(10 * 60_000);
  });
});

describe('keepStableImageUrls', () => {
  const make = (url: string, status: 'complete' | 'queued' = 'complete') => ({
    chapters: { c1: { images: [{ id: 'i1', order: 0, status, url: status === 'complete' ? url : null }], done: 1, total: 1, failed: 0 } },
  });
  it('keeps the first URL across polls that re-sign the image', () => {
    const first = keepStableImageUrls(new Map(), make('https://x/a?token=1'), 0);
    const second = keepStableImageUrls(first.kept, make('https://x/a?token=2'), 30_000);
    expect(second.payload.chapters.c1!.images[0]!.url).toBe('https://x/a?token=1');
  });
  it('takes the fresh URL once the kept one is near expiry', () => {
    const first = keepStableImageUrls(new Map(), make('https://x/a?token=1'), 0);
    const later = keepStableImageUrls(first.kept, make('https://x/a?token=9'), IMAGE_URL_KEEP_MS);
    expect(later.payload.chapters.c1!.images[0]!.url).toBe('https://x/a?token=9');
  });
  it('stops keeping a URL once the image is no longer complete', () => {
    const first = keepStableImageUrls(new Map(), make('https://x/a'), 0);
    const next = keepStableImageUrls(first.kept, make('', 'queued'), 1000);
    expect(next.kept.size).toBe(0);
    expect(next.payload.chapters.c1!.images[0]!.url).toBeNull();
  });
});

describe('keepStableImageUrls (more)', () => {
  const one = (id: string, url: string) => ({ chapters: { c1: { images: [{ id, order: 0, status: 'complete' as const, url }], done: 1, total: 1, failed: 0 } } });
  it('drops an image that left the payload from the kept map', () => {
    const first = keepStableImageUrls(new Map(), one('i1', 'https://x/a?t=1'), 0);
    const next = keepStableImageUrls(first.kept, one('i2', 'https://x/b?t=1'), 1000);
    expect(next.kept.has('i1')).toBe(false);
    expect(next.kept.has('i2')).toBe(true);
  });
  it('takes the fresh URL when the path changed under the same id', () => {
    const first = keepStableImageUrls(new Map(), one('i1', 'https://x/a.png?t=1'), 0);
    const next = keepStableImageUrls(first.kept, one('i1', 'https://x/a.webp?t=2'), 1000);
    expect(next.payload.chapters.c1!.images[0]!.url).toBe('https://x/a.webp?t=2');
  });
});

describe('createInFlightGuard', () => {
  it('starts one job when calls arrive together, then allows the next after it settles', async () => {
    const guard = createInFlightGuard();
    let release!: () => void;
    const job = vi.fn(() => new Promise<string>((resolve) => { release = () => resolve('done'); }));
    const a = guard(job);
    const b = guard(job);
    const c = guard(job);
    expect(job).toHaveBeenCalledTimes(1);
    release();
    expect(await a).toBe('done');
    expect(await b).toBeUndefined();
    expect(await c).toBeUndefined();
    const d = guard(async () => 'again');
    expect(await d).toBe('again');
  });
  it('frees up after an aborted job rejects', async () => {
    const guard = createInFlightGuard();
    const controller = new AbortController();
    const hung = guard(() => new Promise<string>((_, reject) => controller.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))));
    controller.abort();
    await expect(hung).rejects.toThrow('aborted');
    expect(await guard(async () => 'next')).toBe('next');
  });
  it('releases the guard when the job throws', async () => {
    const guard = createInFlightGuard();
    await expect(guard(async () => { throw new Error('x'); })).rejects.toThrow('x');
    expect(await guard(async () => 'ok')).toBe('ok');
  });
});
