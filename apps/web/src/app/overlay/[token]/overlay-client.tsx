'use client';

import { useEffect, useState } from 'react';

import { initialPollRefresh, nextPollRefresh } from '@/lib/creator/poll-refresh';

const WIDTH = 1280;
const HEIGHT = 720;

/** Read-only overlay: shares the viewer refresh policy and clears on denied. */
export function OverlayClient({ token }: { token: string }) {
  const [display, setDisplay] = useState(initialPollRefresh);
  const { poll, phase } = display;
  const [scale, setScale] = useState(1);

  useEffect(() => {
    let active = true;
    let state = initialPollRefresh;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = await fetch(`/api/creator/overlay/${encodeURIComponent(token)}`, { cache: 'no-store' });
        if (!active) return;
        if (response.status === 403) state = nextPollRefresh(state, { kind: 'denied' });
        else if (!response.ok) state = nextPollRefresh(state, { kind: 'failed' });
        else {
          const body = await response.json() as { poll?: unknown };
          state = nextPollRefresh(state, { kind: 'snapshot', poll: body.poll });
        }
      } catch {
        state = nextPollRefresh(state, { kind: 'failed' });
      }
      if (active) {
        setDisplay(state);
        timer = setTimeout(() => void load(), state.delayMs);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [token]);

  useEffect(() => {
    function fit() {
      setScale(Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT));
    }
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const total = poll?.tallies.reduce((sum, t) => sum + t.count, 0) ?? 0;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'transparent' }}>
      <div
        style={{
          width: WIDTH,
          height: HEIGHT,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
          color: '#fff',
          fontFamily: 'sans-serif',
          padding: 48,
          boxSizing: 'border-box',
        }}
      >
        {phase === 'unavailable' && <p>Unavailable, trying again.</p>}
        {poll !== null && (
          <div style={{ background: 'rgba(0,0,0,0.6)', borderRadius: 16, padding: 32, maxWidth: 800 }}>
            <div style={{ fontSize: 40, fontWeight: 700 }}>{poll.title}</div>
            <div style={{ fontSize: 20, opacity: 0.8, marginBottom: 16 }}>
              {poll.status === 'open' ? 'Voting open' : 'Voting closed'} - votes are advisory
            </div>
            {poll.options.map((option) => {
              const count = poll.tallies.find((t) => t.optionId === option.id)?.count ?? 0;
              const pct = total === 0 ? 0 : Math.round((count / total) * 100);
              return (
                <div key={option.id} style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 28 }}>
                    <span>{option.text}</span>
                    <span>{count}</span>
                  </div>
                  <div style={{ height: 12, background: 'rgba(255,255,255,0.2)', borderRadius: 6 }}>
                    <div style={{ width: `${pct}%`, height: 12, background: '#fff', borderRadius: 6 }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
