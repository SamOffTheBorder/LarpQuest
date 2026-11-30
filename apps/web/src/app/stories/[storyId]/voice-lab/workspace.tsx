'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppearance } from '@/components/appearance/appearance-provider';
import { createInFlightGuard, createReadyRefreshGate, keepStableImageUrls, parseVoiceLabImagesPayload, type KeptImageUrls, isVoiceLabReadyMessage, nextImagePollDelay, postVoiceLabImages, postVoiceLabPause, postVoiceLabRefresh, syncVoiceLabStory } from '@/lib/voice-lab-render';

const SIDEcar = 'http://localhost:8000';
const VOICE_LAB = 'http://localhost:5173';

type Props = { storyId: string; storyTitle: string; /** False while another story section is showing: no focus re-sync, no full screen. */ active?: boolean };
export function VoiceLabWorkspace({ storyId, storyTitle, active = true }: Props) {
  const { prefs } = useAppearance();
  const [health, setHealth] = useState<'checking' | 'ready' | 'offline'>('checking');
  const [sync, setSync] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [frame, setFrame] = useState<'waiting' | 'ready' | 'error'>('waiting');
  const [error, setError] = useState<string | null>(null);
  const [fullScreenRequested, setFullScreen] = useState(false);
  const fullScreen = fullScreenRequested && active;
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const syncedRef = useRef(false);
  const runningRef = useRef(false);
  const keptRef = useRef<{ key: string; map: KeptImageUrls }>({ key: '', map: new Map() });
  const frameKey = `${prefs.themePreset}:${prefs.fontPairing}`;

  // Leaving the Voice section drops a full screen request, so it cannot re-engage on return.
  if (!active && fullScreenRequested) setFullScreen(false);

  const run = useCallback(async (): Promise<'ok' | 'failed' | 'skipped'> => {
    if (runningRef.current) return 'skipped';
    runningRef.current = true;
    // The frame state is deliberately not reset here: the iframe reports ready only once.
    setHealth('checking'); setSync('syncing'); setError(null);
    try {
      const healthResponse = await fetch(`${SIDEcar}/health`, { signal: AbortSignal.timeout(4000) });
      if (!healthResponse.ok) throw new Error('Voice Lab sidecar is not healthy.');
      setHealth('ready');
      await syncVoiceLabStory(storyId);
      syncedRef.current = true;
      setSync('synced');
      postVoiceLabRefresh(iframeRef.current?.contentWindow, VOICE_LAB, storyId);
      return 'ok';
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Voice Lab is unavailable.');
      setHealth((current) => current === 'ready' ? current : 'offline');
      setSync('error');
      return 'failed';
    } finally {
      runningRef.current = false;
    }
  }, [storyId]);

  useEffect(() => { void run(); }, [run]);
  // The host keeps this mounted while hidden. On every return to Voice, re-sync the roster (overlap-guarded) and
  // tell the iframe to refresh (roster + latest chapter); even if the sync fails, the chapter may still be new.
  // On leaving, pause any playing audio. The ready gate is untouched: a refresh never causes a ready message.
  const wasActiveRef = useRef(active);
  useEffect(() => {
    const was = wasActiveRef.current;
    wasActiveRef.current = active;
    if (was === active) return;
    const target = iframeRef.current?.contentWindow;
    if (!active) { postVoiceLabPause(target, VOICE_LAB, storyId); return; }
    void run().then((result) => {
      if (result === 'failed') postVoiceLabRefresh(iframeRef.current?.contentWindow, VOICE_LAB, storyId);
    });
  }, [active, run, storyId]);
  useEffect(() => {
    if (!active) return;
    const onFocus = () => void run();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [run, active]);
  useEffect(() => {
    const gate = createReadyRefreshGate(); // one refresh at most per iframe load
    setFrame('waiting'); // a new iframe (theme/font remount) has not reported ready yet
    const onMessage = (event: MessageEvent) => {
      if (!isVoiceLabReadyMessage(event, { origin: VOICE_LAB, source: iframeRef.current?.contentWindow, storyId })) return;
      setFrame('ready');
      // The frame may have loaded its roster before the sync wrote it; ask it to reload.
      if (gate.onReady(syncedRef.current)) postVoiceLabRefresh(iframeRef.current?.contentWindow, VOICE_LAB, storyId);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [storyId, frameKey]);
  // StoryForge chapter images for the player: fetch, post to the frame, poll fast while any row is queued and slowly
  // otherwise (new batches, signed-URL refresh), and refresh at once when the tab becomes visible or focused again.
  useEffect(() => {
    if (!active || frame !== 'ready') return;
    let cancelled = false;
    let timer: number | undefined;
    // Kept URLs survive hiding/showing the section; they reset only for a new story or iframe remount.
    const keptKey = `${storyId}:${frameKey}`;
    if (keptRef.current.key !== keptKey) keptRef.current = { key: keptKey, map: new Map() };
    const controller = new AbortController();
    const guard = createInFlightGuard();
    const tick = () => guard(async () => {
      if (timer !== undefined) { window.clearTimeout(timer); timer = undefined; }
      let queued = false;
      // Each request gets its own controller so a 15 s timeout aborts only that request, not the whole polling loop.
      const request = new AbortController();
      const forwardAbort = () => request.abort();
      controller.signal.addEventListener('abort', forwardAbort);
      const hasAny = typeof AbortSignal.any === 'function';
      const fallbackTimer = hasAny ? undefined : window.setTimeout(() => request.abort(), 15_000);
      try {
        // Timeout and cleanup abort: a hung fetch must not hold the in-flight guard and stop polling.
        const signal = hasAny ? AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]) : request.signal;
        const response = await fetch(`/api/stories/${encodeURIComponent(storyId)}/voice-lab/chapter-images`, { cache: 'no-store', signal });
        if (response.ok) {
          const payload = await response.json() as { chapters?: Record<string, { done: number; total: number }> };
          const parsed = parseVoiceLabImagesPayload(payload);
          if (parsed) {
            const stable = keepStableImageUrls(keptRef.current.map, parsed, Date.now());
            if (!cancelled) {
              keptRef.current.map = stable.kept;
              postVoiceLabImages(iframeRef.current?.contentWindow, VOICE_LAB, storyId, stable.payload);
            }
          }
          queued = Object.values(payload.chapters ?? {}).some((chapter) => chapter.done < chapter.total);
        }
      } catch { /* offline or signed out: the idle poll retries */ } finally {
        if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
        controller.signal.removeEventListener('abort', forwardAbort);
      }
      if (!cancelled) timer = window.setTimeout(() => void tick(), nextImagePollDelay(queued));
    });
    const onVisible = () => { if (document.visibilityState === 'visible') void tick(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    void tick();
    return () => {
      cancelled = true;
      controller.abort();
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [active, frame, storyId, frameKey]);
  useEffect(() => {
    if (frame !== 'waiting') return;
    const timer = window.setTimeout(() => setFrame((current) => current === 'waiting' ? 'error' : current), 8000);
    return () => window.clearTimeout(timer);
  }, [frame, frameKey]);
  useEffect(() => {
    if (!fullScreen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullScreen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [fullScreen]);

  return <section className={fullScreen ? 'fixed inset-0 z-50 flex flex-col overflow-hidden bg-background' : 'flex flex-col gap-4'}>
    {!fullScreen && <div className="rounded-lg border p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Voice Lab</h1><p className="text-sm text-muted-foreground">{storyTitle}</p></div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
            aria-label={fullScreen ? 'Exit full screen Voice Lab' : 'Open Voice Lab full screen'}
            onClick={() => setFullScreen((current) => !current)}
          >
            {fullScreen ? 'Exit full screen' : '⛶ Full screen Voice Lab'}
          </button>
          <button className="rounded-md border px-3 py-2 text-sm disabled:opacity-50" disabled={sync === 'syncing'} onClick={() => void run()}>{sync === 'syncing' ? 'Syncing…' : 'Sync roster'}</button>
        </div>
      </div>
      <div className="mt-4 rounded-md bg-muted/40 p-3 text-sm">
        <p className="font-medium">How Voice Lab works</p>
        <p className="mt-1 text-muted-foreground">This page stays inside StoryForge. Assign voices here, then use <span className="font-medium text-foreground">Render with Voice Lab</span> on the Play page's latest chapter or on the Chapters page. Return here to play the finished chapter.</p>
      </div>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        <span>Sidecar: <b>{health === 'ready' ? 'Ready' : health === 'offline' ? 'Unavailable' : 'Checking…'}</b></span>
        <span>Roster sync: <b>{sync === 'synced' ? 'Synced' : sync === 'error' ? 'Failed' : sync === 'syncing' ? 'Syncing…' : 'Waiting'}</b></span>
        <span>Embedded UI: <b>{frame === 'ready' ? 'Ready' : frame === 'error' ? 'Unavailable' : 'Waiting'}</b></span>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}{health === 'offline' ? ' Start `storyforge-voice-lab.bat`, then retry.' : ''}</p>}
    </div>}
    {fullScreen && <button type="button" className="absolute right-4 top-4 z-10 rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-lg hover:bg-slate-100" onClick={() => setFullScreen(false)}>Exit full screen</button>}
    <iframe ref={iframeRef} key={frameKey} title="Voice Lab" src={`${VOICE_LAB}/?embed=storyforge&storyId=${encodeURIComponent(storyId)}&theme=${encodeURIComponent(prefs.themePreset)}&font=${encodeURIComponent(prefs.fontPairing)}`} allow="microphone; autoplay" className={fullScreen ? 'min-h-0 flex-1 w-full border-0' : 'min-h-[780px] w-full rounded-lg border'} />
  </section>;
}
