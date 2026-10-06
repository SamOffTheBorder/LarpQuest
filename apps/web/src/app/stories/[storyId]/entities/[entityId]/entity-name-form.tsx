'use client';

import { useActionState, useState } from 'react';

import { updateEntityNameAction, type EntityActionState } from '@/app/stories/[storyId]/entities/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const initialState: EntityActionState = { status: 'idle' };

export function EntityNameForm({ storyId, entityId, name }: { storyId: string; entityId: string; name: string }) {
  const [state, action, pending] = useActionState(updateEntityNameAction.bind(null, storyId, entityId), initialState);
  const [draftName, setDraftName] = useState(name);
  return (
    <form action={action} className="flex flex-wrap items-end gap-2 rounded-md border p-3">
      <div className="flex min-w-56 flex-1 flex-col gap-1.5">
        <label htmlFor="entity-name" className="text-sm font-medium">Character name</label>
        <Input id="entity-name" name="name" value={draftName} onChange={(event) => setDraftName(event.target.value)} maxLength={200} required />
      </div>
      <Button type="submit" variant="secondary" disabled={pending}>{pending ? 'Saving…' : 'Save name'}</Button>
      {state.status === 'error' && <p className="basis-full text-sm text-destructive">{state.message}</p>}
    </form>
  );
}
