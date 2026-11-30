import Link from 'next/link';

import type { IllustratorNote } from '@/lib/ai/illustrator-note';

/** One line naming the image model in use; links to the Models setting when the route is paid. Owner/GM views only. */
export function ImageModelLine({ storyId, note }: { storyId: string; note: IllustratorNote | undefined }) {
  if (note === undefined) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {note.text}
      {note.paid && (
        <>
          {' '}
          <Link href={`/stories/${storyId}/settings#models`} className="underline underline-offset-4">Change in Settings, Models</Link>
        </>
      )}
    </p>
  );
}
