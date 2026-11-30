'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { describeImageFailures } from '@/lib/profile/image-messages';

import {
  saveCharacterToLibrary,
  useLibraryCharacterInStory,
  type LibrarySaveResult,
  type LibraryUseResult,
} from './library-actions';

export interface LibraryChoice {
  id: string;
  name: string;
}

function skippedText(skipped: { key: string }[], failed: string[]): string {
  const parts: string[] = [];
  if (skipped.length > 0) parts.push(`Not copied: ${skipped.map((s) => s.key).join(', ')}.`);
  if (failed.length > 0) parts.push(describeImageFailures(failed));
  return parts.join(' ');
}

/** "Use a character from my library" on the Cast screen (design D7). */
export function UseLibraryCharacterButton({ storyId, characters }: { storyId: string; characters: LibraryChoice[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<LibraryUseResult | null>(null);

  function choose(id: string) {
    startTransition(async () => {
      const next = await useLibraryCharacterInStory(storyId, id);
      setResult(next);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setResult(null);
      }}
    >
      <DialogTrigger render={<Button size="sm" variant="outline" />}>Use a character from my library</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>My characters</DialogTitle>
        </DialogHeader>
        {characters.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Your library is empty.{' '}
            <Link href="/settings/characters" className="underline">
              Add a character
            </Link>
            .
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {characters.map((character) => (
              <li key={character.id} className="flex items-center justify-between gap-3 rounded-md border p-2">
                <span className="text-sm">{character.name}</span>
                <Button size="sm" disabled={pending} onClick={() => choose(character.id)}>
                  Add to this story
                </Button>
              </li>
            ))}
          </ul>
        )}
        {result !== null && (
          <div role="status" className={result.status === 'error' ? 'text-sm text-destructive' : 'text-sm'}>
            <p>{result.message}</p>
            {result.status === 'ok' && (
              <>
                <p className="text-muted-foreground">{skippedText(result.skippedKeys, result.imagesFailed)}</p>
                <Link href={`/stories/${storyId}/entities/${result.entityId}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                  Open character
                </Link>
              </>
            )}
          </div>
        )}
        <Link href="/settings/characters" className="text-xs text-muted-foreground underline">
          Manage my characters
        </Link>
      </DialogContent>
    </Dialog>
  );
}

/** "Save to my library" on a character page (design D8). */
export function SaveToLibraryButton({ storyId, entityId }: { storyId: string; entityId: string }) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<LibrarySaveResult | null>(null);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setResult(await saveCharacterToLibrary(storyId, entityId));
          })
        }
      >
        {pending ? 'Saving…' : 'Save to my library'}
      </Button>
      {result !== null && (
        <p role="status" className={result.status === 'error' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
          {result.message}
          {result.status === 'ok' &&
            (result.skippedKeys.length > 0 || result.imagesSkipped.length > 0) &&
            ` ${skippedText(result.skippedKeys, [])}${result.imagesSkipped.length > 0 ? ` ${describeImageFailures(result.imagesSkipped)}` : ''}`}
        </p>
      )}
    </div>
  );
}
