'use client';

import { useActionState, useState } from 'react';

import { updateStoryTitleAction, type SettingsActionState } from '@/app/stories/[storyId]/settings-actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const initialState: SettingsActionState = { status: 'idle' };

export function StoryTitleForm({ storyId, title }: { storyId: string; title: string }) {
  const [state, action, pending] = useActionState(updateStoryTitleAction.bind(null, storyId), initialState);
  const [draftTitle, setDraftTitle] = useState(title);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Story name</CardTitle>
        <CardDescription>Change the name shown to everyone in this story. This does not rewrite the premise or canon.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex flex-1 flex-col gap-1.5">
            <label htmlFor="story-title" className="text-sm font-medium">Name</label>
            <Input id="story-title" name="title" value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} maxLength={200} required />
          </div>
          <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save name'}</Button>
        </form>
        {state.status !== 'idle' && state.message !== undefined && (
          <p className={`mt-2 text-sm ${state.status === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{state.message}</p>
        )}
      </CardContent>
    </Card>
  );
}
