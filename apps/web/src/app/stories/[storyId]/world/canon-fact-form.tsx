'use client';

import { useActionState, useState } from 'react';

import { applyGmCanonEditAction } from '@/app/stories/[storyId]/world/actions';
import {
  initialCanonEditState,
  type CanonEditActionState,
} from '@/app/stories/[storyId]/world/action-state';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

/**
 * Direct GM canon authoring — set or remove a top-level world-ledger key with a
 * required note, applied immediately with no model call. On success the edit
 * shows in the request history below (server revalidates the page).
 */
export function CanonFactForm({ storyId }: { storyId: string }) {
  const boundAction = applyGmCanonEditAction.bind(null, storyId);
  const [state, action, pending] = useActionState<CanonEditActionState, FormData>(
    boundAction,
    initialCanonEditState,
  );
  const [op, setOp] = useState<'set' | 'remove'>('set');
  const [value, setValue] = useState('');

  const valueLooksLikeJson = (() => {
    const trimmed = value.trim();
    if (trimmed.length === 0) return true;
    try {
      JSON.parse(trimmed);
      return true;
    } catch {
      return false;
    }
  })();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Set a canon fact</CardTitle>
        <CardDescription>
          Write directly to the world ledger — no AI in the loop. Every edit is recorded here and on
          the Rules tab as a canon exception with your note.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form action={action} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Operation</span>
            <select
              name="op"
              value={op}
              onChange={(event) => setOp(event.target.value as 'set' | 'remove')}
              className="h-9 rounded-md border bg-transparent px-3 text-sm"
            >
              <option value="set">Set a key</option>
              <option value="remove">Remove a key</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Ledger key</span>
            <Input name="key" required maxLength={120} placeholder="e.g. border_treaty_status" />
          </label>

          {op === 'set' && (
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium">Value</span>
              <Textarea
                name="value"
                rows={3}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                placeholder='A string, or JSON — e.g. "signed at the summit" or {"signed": true}'
              />
              {!valueLooksLikeJson && (
                <span className="text-xs text-muted-foreground">
                  Not valid JSON — this will be stored as a plain string.
                </span>
              )}
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Note (why)</span>
            <Input
              name="note"
              required
              minLength={1}
              maxLength={500}
              placeholder="Recorded as the reason on the Rules tab"
            />
          </label>

          <div className="flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              {pending ? 'Applying…' : 'Apply canon fact'}
            </Button>
            {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
            {state.status === 'success' && (
              <p className="text-sm text-muted-foreground">Applied to the world ledger.</p>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
