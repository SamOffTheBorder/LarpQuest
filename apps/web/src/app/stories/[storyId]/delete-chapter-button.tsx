'use client';

import { useState, useTransition } from 'react';

import { deleteChapterAction } from '@/app/stories/[storyId]/rollback-actions';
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
 * Owner-only, from the archive view. Permanently removes an archived chapter
 * row and everything derived from it, after reversing its entity effects.
 * Irreversible — the prose is gone, unlike `ArchiveChapterButton` which is
 * recoverable and `RollbackButton` which leaves the prose visible.
 */
export function DeleteChapterButton({
  storyId,
  chapterId,
  turnNumber,
}: {
  storyId: string;
  chapterId: string;
  turnNumber: number;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function run() {
    setError(null);
    startTransition(async () => {
      const result = await deleteChapterAction(storyId, chapterId);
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
        Delete chapter
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Chapter {turnNumber}?</DialogTitle>
          <DialogDescription>
            This permanently removes the chapter and its prose, along with any images,
            videos, reports, and queued extraction work. Entity changes this chapter made
            are reversed first (a field a later chapter has since changed is left alone).
            If this is the latest chapter, its turn number is freed for a new turn. This
            cannot be undone.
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
