'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { deleteFailedTurnAction } from '@/app/stories/[storyId]/actions';
import { Button } from '@/components/ui/button';

export function DeleteFailedTurnButton({ storyId, turnId }: { storyId: string; turnId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <div className="flex flex-col gap-1"><Button type="button" variant="destructive" disabled={pending} onClick={async () => {
    if (!window.confirm('Delete this failed generation and all of its submitted choices? This cannot be undone.')) return;
    setPending(true); setError(null);
    const result = await deleteFailedTurnAction(storyId, turnId);
    if (result.status === 'error') { setError(result.message ?? 'Could not delete the failed generation.'); setPending(false); return; }
    router.refresh();
  }}>Delete failed generation</Button>{error !== null && <p className="text-xs text-destructive">{error}</p>}</div>;
}
