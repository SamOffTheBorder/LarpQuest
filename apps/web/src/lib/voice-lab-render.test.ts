import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getVoiceLabRenderMode,
  setVoiceLabRenderMode,
  startVoiceLabRender,
} from './voice-lab-render';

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
  it('defaults to off and persists a GM browser choice locally', () => {
    expect(getVoiceLabRenderMode()).toBe('off');
    setVoiceLabRenderMode('auto');
    expect(getVoiceLabRenderMode()).toBe('auto');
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
