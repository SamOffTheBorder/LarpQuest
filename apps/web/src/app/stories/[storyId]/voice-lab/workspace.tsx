'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAppearance } from '@/components/appearance/appearance-provider';
import { syncVoiceLabStory } from '@/lib/voice-lab-render';

const SIDEcar = 'http://localhost:8000';
const VOICE_LAB = 'http://localhost:5173';

type Props = { storyId: string; storyTitle: string };
export function VoiceLabWorkspace({ storyId, storyTitle }: Props) {
  const { prefs } = useAppearance();
  const [health, setHealth] = useState<'checking' | 'ready' | 'offline'>('checking');
  const [sync, setSync] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [frame, setFrame] = useState<'waiting' | 'ready' | 'error'>('waiting');
  const [error, setError] = useState<string | null>(null);
  const [fullScreen, setFullScreen] = useState(false);

  const run = useCallback(async () => {
    setHealth('checking'); setFrame('waiting'); setSync('syncing'); setError(null);
    try {
      const healthResponse = await fetch(`${SIDEcar}/health`, { signal: AbortSignal.timeout(4000) });
      if (!healthResponse.ok) throw new Error('Voice Lab sidecar is not healthy.');
      setHealth('ready');
      await syncVoiceLabStory(storyId);
      setSync('synced');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Voice Lab is unavailable.');
      setHealth((current) => current === 'ready' ? current : 'offline');
      setSync('error');
    }
  }, [storyId]);

  useEffect(() => { void run(); }, [run]);
  useEffect(() => {
    const onFocus = () => void run();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [run]);
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== VOICE_LAB || event.source !== document.querySelector('iframe')?.contentWindow) return;
      if (event.data?.type === 'storyforge:voice-lab-ready' && event.data.storyId === storyId) setFrame('ready');
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [storyId]);
  useEffect(() => {
    if (frame !== 'waiting') return;
    const timer = window.setTimeout(() => setFrame((current) => current === 'waiting' ? 'error' : current), 8000);
    return () => window.clearTimeout(timer);
  }, [frame]);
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
        <p className="mt-1 text-muted-foreground">This page stays inside StoryForge. Assign voices here, then use <span className="font-medium text-foreground">Render with Voice Lab</span> on a chapter. Return here to play the finished chapter.</p>
      </div>
      <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
        <span>Sidecar: <b>{health === 'ready' ? 'Ready' : health === 'offline' ? 'Unavailable' : 'Checking…'}</b></span>
        <span>Roster sync: <b>{sync === 'synced' ? 'Synced' : sync === 'error' ? 'Failed' : sync === 'syncing' ? 'Syncing…' : 'Waiting'}</b></span>
        <span>Embedded UI: <b>{frame === 'ready' ? 'Ready' : frame === 'error' ? 'Unavailable' : 'Waiting'}</b></span>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}{health === 'offline' ? ' Start `storyforge-voice-lab.bat`, then retry.' : ''}</p>}
    </div>}
    {fullScreen && <button type="button" className="absolute right-4 top-4 z-10 rounded-md bg-white px-4 py-2 text-sm font-semibold text-slate-900 shadow-lg hover:bg-slate-100" onClick={() => setFullScreen(false)}>Exit full screen</button>}
    <iframe key={`${prefs.themePreset}:${prefs.fontPairing}`} title="Voice Lab" src={`${VOICE_LAB}/?embed=storyforge&storyId=${encodeURIComponent(storyId)}&theme=${encodeURIComponent(prefs.themePreset)}&font=${encodeURIComponent(prefs.fontPairing)}`} allow="microphone; autoplay" className={fullScreen ? 'min-h-0 flex-1 w-full border-0' : 'min-h-[780px] w-full rounded-lg border'} onLoad={() => setFrame('ready')} />
  </section>;
}
