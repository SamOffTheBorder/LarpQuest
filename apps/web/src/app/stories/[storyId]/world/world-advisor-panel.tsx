'use client';

import { useActionState, useState, useTransition } from 'react';

import {
  applyWorldAdvisorEditAction,
  askWorldAdvisorAction,
} from '@/app/stories/[storyId]/world/actions';
import {
  initialWorldAdvisorState,
  type WorldAdvisorActionState,
} from '@/app/stories/[storyId]/world/action-state';
import type { WorldAdvisorRequest } from '@/lib/engine/world-advisor';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';

function groundingLabel(grounding: WorldAdvisorRequest['grounding']): string {
  return grounding === 'grounded' ? 'Grounded in current state' : grounding === 'mixed' ? 'Mixed evidence' : 'Unknown / needs GM judgment';
}

function RequestCard({ request, isGM }: { request: WorldAdvisorRequest; isGM: boolean }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<WorldAdvisorActionState | null>(null);
  const hasPatch = request.proposedPatch.length > 0;

  function applyPatch() {
    startTransition(async () => {
      const next = await applyWorldAdvisorEditAction(request.storyId, request.id);
      setResult(next);
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardDescription>{new Date(request.createdAt).toLocaleString()}</CardDescription>
        <CardTitle className="text-base">{request.question}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="whitespace-pre-wrap text-sm">{request.answer}</p>
        <p className="text-xs text-muted-foreground">{groundingLabel(request.grounding)}</p>
        {hasPatch && (
          <div className="rounded-md border bg-muted/30 p-3">
            <p className="mb-2 text-sm font-medium">Proposed world-ledger change</p>
            <ul className="list-disc space-y-1 pl-5 text-xs">
              {request.proposedPatch.map((operation) => (
                <li key={`${operation.op}:${operation.key}`}>
                  <code>{operation.op} {operation.key}</code>
                  {operation.op === 'set' && <span>: {JSON.stringify(operation.value)}</span>}
                </li>
              ))}
            </ul>
            {isGM && request.status === 'answered' && (
              <Button className="mt-3" size="sm" onClick={applyPatch} disabled={pending}>
                {pending ? 'Applying…' : 'Apply to world ledger'}
              </Button>
            )}
            {!isGM && request.status === 'answered' && (
              <p className="mt-2 text-xs text-muted-foreground">A GM must approve this change.</p>
            )}
          </div>
        )}
        {request.status === 'applied' && (
          <p className="text-xs text-muted-foreground">Applied to the world ledger.</p>
        )}
        {result?.status === 'error' && <p className="text-sm text-destructive">{result.message}</p>}
      </CardContent>
    </Card>
  );
}

export function WorldAdvisorPanel({
  storyId,
  requests,
  isGM,
}: {
  storyId: string;
  requests: WorldAdvisorRequest[];
  isGM: boolean;
}) {
  const boundAction = askWorldAdvisorAction.bind(null, storyId);
  const [state, action, pending] = useActionState(boundAction, initialWorldAdvisorState);
  const latest = state.request;

  // Asking is owner/GM only (the advisor sees GM-private ledger content), and
  // stored answers are GM-only too, so there is nothing here for a player.
  if (!isGM) {
    return null;
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Ask about this world</CardTitle>
          <CardDescription>
            Ask about canon, continuity, open threads, or possible future directions. The advisor can suggest a ledger fact; it never changes story state without GM approval.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={action} className="flex flex-col gap-3">
            <Textarea name="question" required minLength={1} maxLength={2000} rows={4} placeholder="What does the current canon establish about…?" />
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={pending}>{pending ? 'Consulting…' : 'Ask the World Advisor'}</Button>
              {state.status === 'error' && <p className="text-sm text-destructive">{state.message}</p>}
            </div>
          </form>
          {latest && <div className="mt-4"><RequestCard request={latest} isGM={isGM} /></div>}
        </CardContent>
      </Card>

      {requests.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">Recent questions</h2>
          {requests.map((request) => <RequestCard key={request.id} request={request} isGM={isGM} />)}
        </div>
      )}
    </div>
  );
}
