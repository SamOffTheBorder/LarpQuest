'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { initialPollRefresh, nextPollRefresh, type PollRefreshResult } from '@/lib/creator/poll-refresh';

/** Viewer poll display. All text is rendered as text; nothing is injected as HTML. */
export function ViewerClient({ storyId, creatorId }: { storyId: string; creatorId: string }) {
  const [display, setDisplay] = useState(initialPollRefresh);
  const displayRef = useRef(initialPollRefresh);
  const { phase, poll } = display;
  const [chosen, setChosen] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [busy, setBusy] = useState(false);

  const query = new URLSearchParams({ s: storyId, c: creatorId }).toString();

  const apply = useCallback((result: PollRefreshResult) => {
    const previous = displayRef.current;
    const next = nextPollRefresh(previous, result);
    if (next.poll?.options.map((o) => o.id).join(',') !== previous.poll?.options.map((o) => o.id).join(',')) {
      setChosen(null);
      setMessage(null);
      setNeedsSignIn(false);
    }
    displayRef.current = next;
    setDisplay(next);
  }, []);

  const refresh = useCallback(async (active: () => boolean = () => true) => {
    try {
      const response = await fetch(`/api/creator/polls/current?${query}`, { cache: 'no-store' });
      if (!active()) return;
      if (response.status === 403) {
        apply({ kind: 'denied' });
      } else if (!response.ok) {
        apply({ kind: 'failed' });
      } else {
        const body = await response.json() as { poll?: unknown };
        if (active()) apply({ kind: 'snapshot', poll: body.poll });
      }
    } catch {
      if (active()) apply({ kind: 'failed' });
    }
  }, [query, apply]);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      await refresh(() => active);
      if (active) timer = setTimeout(() => void load(), displayRef.current.delayMs);
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [refresh]);

  async function vote(optionId: string) {
    if (busy || chosen !== null) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/creator/polls/current/vote?${query}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionId }),
        cache: 'no-store',
      });
      const body = (await response.json().catch(() => ({}))) as { outcome?: string; poll?: unknown };
      if (response.status === 403) {
        apply({ kind: 'denied' });
        return;
      }
      if (body.poll !== undefined && body.poll !== null) apply({ kind: 'snapshot', poll: body.poll });
      switch (body.outcome) {
        case 'success':
        case 'repeat':
          setChosen(optionId);
          setMessage('Vote counted.');
          break;
        case 'conflict':
          setMessage('You already voted in this poll.');
          break;
        case 'sign_in_required':
          setNeedsSignIn(true);
          break;
        case 'unconfirmed':
          setMessage('Vote received, refreshing.');
          void refresh();
          break;
        case 'closed':
          setMessage('This poll has closed.');
          void refresh();
          break;
        default:
          setMessage('Your vote could not be counted.');
      }
    } catch {
      setMessage('Your vote could not be counted.');
    } finally {
      setBusy(false);
    }
  }

  const countFor = (optionId: string) => poll?.tallies.find((t) => t.optionId === optionId)?.count ?? 0;

  return (
    <section className="flex flex-col gap-4" aria-live="polite">
      {phase === 'loading' && <p>Loading.</p>}
      {phase === 'denied' && <p>This link is no longer available.</p>}
      {phase === 'unavailable' && <p>Unavailable, trying again.</p>}
      {phase === 'ready' && poll === null && <p>No poll is running right now.</p>}
      {poll !== null && phase !== 'denied' && (
        <>
          <h1 className="text-2xl font-semibold">{poll.title}</h1>
          <p className="text-sm">{poll.status === 'open' ? 'Voting is open.' : 'Voting is closed.'}</p>
          <ul className="flex flex-col gap-2">
            {poll.options.map((option) => (
              <li key={option.id} className="flex items-center justify-between gap-3 rounded border p-3">
                <span>{option.text}</span>
                <span className="flex items-center gap-3">
                  <span aria-label="votes">{countFor(option.id)}</span>
                  {poll.status === 'open' && (
                    <button
                      type="button"
                      className="rounded border px-3 py-1 disabled:opacity-50"
                      disabled={busy || chosen !== null}
                      onClick={() => void vote(option.id)}
                    >
                      {chosen === option.id ? 'Your vote' : 'Vote'}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {message !== null && <p>{message}</p>}
      {needsSignIn && (
        <p>
          This poll needs you to sign in to vote. <a className="underline" href="/sign-in">Sign in</a>, then open the
          link again.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Votes are advisory: the creator decides. One vote per browser only stops casual repeat voting.
      </p>
    </section>
  );
}
