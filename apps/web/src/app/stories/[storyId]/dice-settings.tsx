'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { updateStoryDiceAudienceAction, updateStoryResolutionAction, type SettingsActionState } from '@/app/stories/[storyId]/settings-actions';
import { chooseDiceModel, displayName, initialDiceForm, type DiceModelOption } from '@/app/stories/[storyId]/dice-settings-data';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const initialState: SettingsActionState = { status: 'idle' };

export function DiceSettings({ storyId, settings, models, audiences }: {
  storyId: string;
  settings: { model: string; config: Readonly<Record<string, unknown>>; readOnly: boolean; hiddenAudience: string };
  models: DiceModelOption[];
  audiences: string[];
}) {
  const router = useRouter();
  const [form, setForm] = useState(() => initialDiceForm(settings.model, settings.config));
  const [audience, setAudience] = useState(settings.hiddenAudience);
  const [resolutionState, resolutionAction, resolutionPending] = useActionState(updateStoryResolutionAction.bind(null, storyId), initialState);
  const [audienceState, audienceAction, audiencePending] = useActionState(updateStoryDiceAudienceAction.bind(null, storyId), initialState);
  useEffect(() => { if (resolutionState.status === 'success') router.refresh(); }, [resolutionState, router]);
  useEffect(() => { if (audienceState.status === 'success') router.refresh(); }, [audienceState, router]);
  const selected = models.find(option => option.name === form.model);
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Dice resolution</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-5">
        {settings.readOnly ? (
          <div className="space-y-2 text-sm">
            <p>The model and configuration come from the story's universe version and cannot be changed here.</p>
            <p>Model: {form.model ? displayName(form.model) : 'Off'}</p>
            <pre className="overflow-auto rounded-md border p-2">{JSON.stringify(settings.config, null, 2)}</pre>
          </div>
        ) : (
          <form action={resolutionAction} className="flex flex-col gap-3">
            <label className="flex flex-col gap-1 text-sm">Resolution model
              <select name="resolutionModel" value={form.model} onChange={event => setForm(chooseDiceModel(event.target.value, models))} className="rounded-md border p-2">
                <option value="">Off</option>
                {models.map(option => <option key={option.name} value={option.name}>{displayName(option.name)}</option>)}
              </select>
            </label>
            {form.model ? <>
              <label className="flex flex-col gap-1 text-sm">Configuration (JSON)
                <textarea name="resolutionConfig" value={form.config} onChange={event => setForm({ ...form, config: event.target.value })} rows={12} className="rounded-md border p-2 font-mono" aria-describedby="dice-config-help dice-config-message" />
              </label>
              <details id="dice-config-help" className="text-sm"><summary>Configuration fields and limits</summary><p>Additional cross-field rules are checked when saved. Fill in required fields before saving.</p><pre className="overflow-auto rounded-md border p-2">{selected?.shape}</pre></details>
            </> : <input type="hidden" name="resolutionConfig" value="" />}
            {resolutionState.message && <p id="dice-config-message" role={resolutionState.status === 'error' ? 'alert' : 'status'} className="text-sm">{resolutionState.message}</p>}
            <Button type="submit" disabled={resolutionPending}>{resolutionPending ? 'Saving…' : 'Save dice settings'}</Button>
          </form>
        )}
        <form action={audienceAction} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">Who can see hidden rolls
            <select name="hiddenAudience" value={audience} onChange={event => setAudience(event.target.value)} className="rounded-md border p-2">
              {audiences.map(value => <option key={value} value={value}>{displayName(value)}</option>)}
            </select>
          </label>
          <p className="text-sm text-muted-foreground">This applies to rolls made from now on; existing rolls keep the audience they were made with.</p>
          {audienceState.message && <p role={audienceState.status === 'error' ? 'alert' : 'status'} className="text-sm">{audienceState.message}</p>}
          <Button type="submit" disabled={audiencePending}>{audiencePending ? 'Saving…' : 'Save audience'}</Button>
        </form>
      </CardContent>
    </Card>
  );
}
