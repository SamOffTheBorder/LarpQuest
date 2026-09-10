'use client';

import { useActionState, useEffect, useState } from 'react';
import { updateTalkativenessAction, type SettingsActionState } from '@/app/stories/[storyId]/settings-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const initialState: SettingsActionState = { status: 'idle' };

export function TalkativenessSettings({ storyId, value }: { storyId: string; value: number }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(value);
  const boundAction = updateTalkativenessAction.bind(null, storyId);
  const [state, action, pending] = useActionState(boundAction, initialState);
  useEffect(() => { setSelected(value); }, [value]);

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="self-start text-xs text-muted-foreground underline">Dialogue settings</button>;

  const description = selected >= 3.5
    ? 'Extreme — dialogue dominates, without repetitive filler.'
    : selected >= 2
      ? 'Very talkative — favor extended back-and-forth dialogue.'
    : selected >= 1.15
      ? 'Talkative — let characters speak more often.'
      : selected <= 0.85
        ? 'Narrative — allow more scene summary and less dialogue.'
        : 'Balanced — mix direct speech with narration.';

  return <Card>
    <CardHeader><CardTitle className="text-base">Dialogue density</CardTitle><CardDescription>Controls how much the writing model lets characters talk in future chapters.</CardDescription></CardHeader>
    <CardContent>
      <form action={action} className="flex flex-col gap-3">
        <label htmlFor="talkativeness" className="flex items-center justify-between gap-4 text-sm font-medium">
          <span>Talkativeness multiplier<br /><span className="font-normal text-muted-foreground">{description}</span></span>
          <output className="min-w-12 text-right text-lg font-semibold">{selected.toFixed(1)}×</output>
        </label>
        <input id="talkativeness" name="talkativeness" type="range" min="0.5" max="5" step="0.1" value={selected} onChange={(event) => setSelected(Number(event.target.value))} />
        <div className="flex justify-between text-xs text-muted-foreground"><span>More narration</span><span>More character dialogue</span></div>
        {state.message && <p className={state.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{state.message}</p>}
        <div className="flex gap-2"><Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save dialogue setting'}</Button><Button type="button" variant="outline" onClick={() => setOpen(false)}>Close</Button></div>
      </form>
    </CardContent>
  </Card>;
}
