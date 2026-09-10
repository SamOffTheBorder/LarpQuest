'use client';

import { useState, useTransition } from 'react';

import {
  archiveChapterAction,
  restoreChapterAction,
} from '@/app/stories/[storyId]/rollback-actions';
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
 * Owner-only. Archiving pulls a chapter out of the reading flow, export,
 * share view, and search — reversibly, with no effect on prose, turn number,
 * or entity state. `archived` renders the reverse ("Restore") for use in the
 * archive view.
 */
export function ArchiveChapterButton({
  storyId,
  chapterId,
  turnNumber,
  archived = false,
}: {
  storyId: string;
  chapterId: string;
  turnNumber: number;
  archived?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function runRestore() {
    setError(null);
    startTransition(async () => {
      const result = await restoreChapterAction(storyId, chapterId);
      if (result.status === 'error') {
        setError(result.message ?? 'Something went wrong.');
      }
    });
  }

  function runArchive() {
    setError(null);
    startTransition(async () => {
      const result = await archiveChapterAction(storyId, chapterId);
      if (result.status === 'error') {
        setError(result.message ?? 'Something went wrong.');
        return;
      }
      setOpen(false);
    });
  }

  if (archived) {
    return (
      <div className="flex flex-col items-end gap-1">
        <Button variant="outline" size="sm" disabled={pending} onClick={runRestore}>
          {pending ? 'Restoring…' : 'Restore'}
        </Button>
        {error !== null && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        Archive chapter
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Archive Chapter {turnNumber}?</DialogTitle>
          <DialogDescription>
            The chapter is removed from the story&rsquo;s reading flow, export, share view,
            and search for everyone. Its prose, turn number, and entity effects are
            untouched, and you can restore it from the story&rsquo;s archive at any time.
          </DialogDescription>
        </DialogHeader>
        {error !== null && <p className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={runArchive} disabled={pending}>
            {pending ? 'Archiving…' : 'Archive'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
