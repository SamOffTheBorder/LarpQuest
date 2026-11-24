import type { Metadata } from 'next';

import { ViewerClient } from './viewer-client';

export const metadata: Metadata = {
  title: 'Audience poll',
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
};

/**
 * The viewer page. It shows nothing from the server: the client asks the poll
 * snapshot route, which verifies the audience cookie set by the join route.
 */
export default async function ViewersPage({
  searchParams,
}: {
  searchParams: Promise<{ s?: string | string[]; c?: string | string[] }>;
}) {
  const { s, c } = await searchParams;
  const storyId = typeof s === 'string' ? s : '';
  const creatorId = typeof c === 'string' ? c : '';
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-8">
      <ViewerClient storyId={storyId} creatorId={creatorId} />
    </main>
  );
}
