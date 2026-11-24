'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import { generateChapterImagesAction } from '@/app/stories/[storyId]/illustration-actions';
import { Button } from '@/components/ui/button';

/** Owner/GM only. Used for "Generate images" and for "Retry" (both rebuild prompts from public prose). */
export function GenerateImagesButton({
  storyId,
  chapterId,
  label,
}: {
  storyId: string;
  chapterId: string;
  label: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  function run() {
    setMessage(null);
    startTransition(async () => {
      const result = await generateChapterImagesAction(storyId, chapterId);
      setMessage({ error: result.status === 'error', text: result.message });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <Button variant="outline" size="sm" disabled={pending} onClick={run}>
        {pending ? 'Starting…' : label}
      </Button>
      {message !== null && (
        <p className={message.error ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>{message.text}</p>
      )}
    </div>
  );
}
