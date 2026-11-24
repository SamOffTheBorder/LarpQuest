'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DEFAULT_VOICE_LAB_RENDER_MODE, getVoiceLabRenderMode, getVoiceLabRenderStatus, setVoiceLabRenderMode, startVoiceLabRender, type VoiceLabRenderJob, type VoiceLabRenderMode } from '@/lib/voice-lab-render';

function useVoiceLabMode() {
  const [mode, setMode] = useState<VoiceLabRenderMode>(DEFAULT_VOICE_LAB_RENDER_MODE);
  useEffect(() => { const sync = () => setMode(getVoiceLabRenderMode()); sync(); window.addEventListener('voice-lab-render-mode-changed', sync); return () => window.removeEventListener('voice-lab-render-mode-changed', sync); }, []);
  return [mode, setMode] as const;
}

export function VoiceLabRenderSettings() {
  const [mode, setMode] = useVoiceLabMode();
  return <Card><CardHeader><CardTitle className="text-base">Voice Lab chapter rendering</CardTitle><CardDescription>Runs only on this browser through your local Voice Lab service.</CardDescription></CardHeader><CardContent><label className="flex flex-col gap-1.5 text-sm font-medium">When a chapter finishes<select className="h-8 rounded-md border border-input bg-transparent px-2 text-sm" value={mode} onChange={(event) => { const next = event.target.value as VoiceLabRenderMode; setVoiceLabRenderMode(next); setMode(next); }}><option value="off">Off — do not use Voice Lab</option><option value="manual">Manual — render selected chapters</option><option value="auto">Automatic — render after I finish a chapter</option></select></label></CardContent></Card>;
}

function formatTime(seconds: number) { return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`; }

export function VoiceLabRenderButton({ chapterId, prose, storyId, turnNumber }: { chapterId: string; prose: string; storyId?: string; turnNumber?: number }) {
  const [mode] = useVoiceLabMode();
  const [status, setStatus] = useState<string | null>(null);
  const [job, setJob] = useState<VoiceLabRenderJob | null>(null);
  const [pending, setPending] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => { if (!job || (job.status !== 'queued' && job.status !== 'running')) return; const timer = window.setInterval(async () => { setNow(Date.now()); try { const next = await getVoiceLabRenderStatus(job.id); setJob(next); if (next.status === 'completed' || next.status === 'failed') setStatus(next.status === 'completed' ? 'Voice Lab render complete.' : next.error ?? 'Voice Lab render failed.'); } catch { /* retain last snapshot */ } }, 1000); return () => window.clearInterval(timer); }, [job]);
  useEffect(() => { if (startedAt === null || !job || (job.status !== 'queued' && job.status !== 'running')) return; const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, [startedAt, job]);
  if (mode !== 'manual') return null;
  const elapsedSeconds = startedAt === null ? 0 : Math.max(0, Math.floor((now - startedAt) / 1000));
  const completed = job?.completed ?? 0; const total = job?.total ?? 0;
  const remainingSeconds = completed > 0 && total > completed && startedAt !== null ? Math.max(0, Math.ceil((elapsedSeconds / completed) * (total - completed))) : null;
  return <div className="mb-5 flex flex-wrap items-center gap-2"><Button size="sm" variant="outline" disabled={pending} onClick={async () => { setPending(true); setStatus(null); setJob(null); setStartedAt(Date.now()); setNow(Date.now()); try { const next = await startVoiceLabRender(chapterId, prose, storyId, turnNumber ? `Chapter ${turnNumber}` : undefined); setJob(next); setStatus(`Render ${next.status}. Open Voice Lab to assign voices or play it.`); } catch (error) { setStatus(error instanceof Error ? error.message : 'Voice Lab render failed.'); setStartedAt(null); } finally { setPending(false); } }}>{pending ? 'Starting Voice Lab…' : 'Render with Voice Lab'}</Button>{storyId && <Link href={`/stories/${storyId}/voice-lab`} className={buttonVariants({ size: 'sm', variant: 'outline' })}>Open Voice Lab</Link>}{status !== null && <span className="w-full break-words text-xs text-foreground" role="status" aria-live="polite">{status}</span>}{job !== null && <span className="w-full text-xs text-muted-foreground" aria-live="polite">Rendered {completed}{total > 0 ? `/${total}` : ''} · elapsed {formatTime(elapsedSeconds)}{remainingSeconds !== null ? ` · about ${formatTime(remainingSeconds)} remaining` : ''}</span>}</div>;
}
