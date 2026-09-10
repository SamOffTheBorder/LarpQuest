'use client';

import { useState, useTransition } from 'react';

import { deleteOrphanTurnAction } from '@/app/stories/[storyId]/rollback-actions';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

/**
 * Owner-only, from the archive view. Deletes a `published` turn row whose
 * chapter has already been purged, so its turn number is fully free for a
 * new turn.
 */
export function DeleteOrphanTurnButton({
  storyId,
  turnId,
  turnNumber,
}: {
  storyId: string;
  turnId: string;
  turnNumber: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run() {
    setError(null);
    startTransition(async () => {
      const result = await deleteOrphanTurnAction(storyId, turnId);
      if (result.status === 'error') {
        setError(result.message ?? 'Something went wrong.');
        return;
      }
      setOpen(false);
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger render={<Button variant="destructive" size="sm" />}>
        Delete turn record
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete the turn {turnNumber} record?</DialogTitle>
          <DialogDescription>
            The chapter for turn {turnNumber} has already been permanently deleted. This
            removes the leftover turn record too, so turn {turnNumber} becomes available
            for a new turn. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {error !== null && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={run} disabled={pending}>
            {pending ? 'Deleting…' : 'Delete permanently'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
