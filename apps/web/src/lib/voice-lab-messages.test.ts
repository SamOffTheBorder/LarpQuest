import { describe, expect, it, vi } from 'vitest';
import { createReadyRefreshGate, isVoiceLabReadyMessage, postVoiceLabRefresh } from './voice-lab-render';

const win = {};
const expected = { origin: 'http://localhost:5173', source: win, storyId: 's1' };
const ok = { origin: 'http://localhost:5173', source: win, data: { type: 'storyforge:voice-lab-ready', storyId: 's1' } };

describe('isVoiceLabReadyMessage', () => {
  it('accepts the matching message', () => expect(isVoiceLabReadyMessage(ok, expected)).toBe(true));
  it('rejects wrong origin', () => expect(isVoiceLabReadyMessage({ ...ok, origin: 'http://evil' }, expected)).toBe(false));
  it('rejects wrong source', () => expect(isVoiceLabReadyMessage({ ...ok, source: {} }, expected)).toBe(false));
  it('rejects null source', () => expect(isVoiceLabReadyMessage({ ...ok, source: null }, { ...expected, source: null })).toBe(false));
  it('rejects wrong story or type', () => {
    expect(isVoiceLabReadyMessage({ ...ok, data: { type: 'storyforge:voice-lab-ready', storyId: 's2' } }, expected)).toBe(false);
    expect(isVoiceLabReadyMessage({ ...ok, data: { type: 'x', storyId: 's1' } }, expected)).toBe(false);
    expect(isVoiceLabReadyMessage({ ...ok, data: null }, expected)).toBe(false);
  });
});

describe('postVoiceLabRefresh', () => {
  it('posts to the exact origin', () => {
    const postMessage = vi.fn();
    expect(postVoiceLabRefresh({ postMessage }, 'http://localhost:5173', 's1')).toBe(true);
    expect(postMessage).toHaveBeenCalledWith({ type: 'storyforge:voice-lab-refresh', storyId: 's1' }, 'http://localhost:5173');
  });
  it('refuses wildcard origin and missing target', () => {
    const postMessage = vi.fn();
    expect(postVoiceLabRefresh({ postMessage }, '*', 's1')).toBe(false);
    expect(postVoiceLabRefresh(null, 'http://localhost:5173', 's1')).toBe(false);
    expect(postMessage).not.toHaveBeenCalled();
  });
});

describe('createReadyRefreshGate', () => {
  it('does not refresh before the roster is synced, and does not consume the gate', () => {
    const gate = createReadyRefreshGate();
    expect(gate.onReady(false)).toBe(false);
    expect(gate.onReady(true)).toBe(true);
  });
  it('refreshes at most once, so a refresh-triggered ready cannot cause another refresh', () => {
    const gate = createReadyRefreshGate();
    const postMessage = vi.fn();
    // Simulate a frame that (wrongly) answers every refresh with another ready message.
    const frameReady = (depth: number) => {
      if (depth > 50) return;
      if (gate.onReady(true)) { postVoiceLabRefresh({ postMessage }, 'http://localhost:5173', 's1'); frameReady(depth + 1); }
    };
    frameReady(0);
    expect(postMessage).toHaveBeenCalledTimes(1);
  });
});
