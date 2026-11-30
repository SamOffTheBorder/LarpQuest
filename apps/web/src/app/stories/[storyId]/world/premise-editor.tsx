'use client';

import { useActionState } from 'react';

import { setPremiseAction } from '@/app/stories/[storyId]/world/actions';
import {
  initialPremiseEditState,
  type PremiseEditActionState,
} from '@/app/stories/[storyId]/world/action-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

export interface PremiseEditorValues {
  tldr: string;
  setting: string;
  openingSituation: string;
  toneGuidance: string;
}

const FIELDS: { name: keyof PremiseEditorValues; label: string; rows: number }[] = [
  { name: 'tldr', label: 'In short', rows: 2 },
  { name: 'setting', label: 'Setting', rows: 4 },
  { name: 'openingSituation', label: 'Opening situation', rows: 4 },
  { name: 'toneGuidance', label: 'Tone', rows: 3 },
];

/** GM premise editor. The narrator reads these sections, so edits steer narration too. */
export function PremiseEditor({ storyId, values }: { storyId: string; values: PremiseEditorValues }) {
  const boundAction = setPremiseAction.bind(null, storyId);
  const [state, action, pending] = useActionState<PremiseEditActionState, FormData>(
    boundAction,
    initialPremiseEditState,
  );

  const errorCount = state.status === 'error' ? state.message : '';

  return (
    <Card>
      <CardHeader>
        <CardTitle>Premise</CardTitle>
        <CardDescription>
          Shown to every member on this tab and the story page. The narrator also reads it, so
          changes steer narration. Leave a box empty to remove that section.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-3">
          {FIELDS.map((field) => (
            <input key={`orig-${field.name}`} type="hidden" name={`original.${field.name}`} value={values[field.name]} />
          ))}
          {FIELDS.map((field) => (
            <label key={field.name} className="flex flex-col gap-1 text-sm">
              <span className="font-medium">{field.label}</span>
              <Textarea
                key={`${field.name}-${state.status === 'error' ? 'err' : 'ok'}-${errorCount}`}
                name={field.name}
                rows={field.rows}
                maxLength={8000}
                defaultValue={state.status === 'error' && state.values ? state.values[field.name] : values[field.name]}
              />
            </label>
          ))}
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? 'Saving…' : 'Save premise'}
            </Button>
            {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
            {state.status === 'success' && <p className="text-sm text-muted-foreground">Premise saved.</p>}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
