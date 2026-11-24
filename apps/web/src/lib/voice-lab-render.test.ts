import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getVoiceLabRenderMode,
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
