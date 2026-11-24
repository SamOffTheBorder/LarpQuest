import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { StoryNotFoundError } from '@/lib/engine/stories';
import { getStoryCostUsd } from '@/lib/engine/usage-summary';
import { visibleStorySections } from '@/lib/story-sections';
import { Badge } from '@/components/ui/badge';
import { StoryNav } from '@/app/stories/[storyId]/story-nav';
import { StoryToolsMenu } from '@/app/stories/[storyId]/story-tools-menu';
import { VoiceLabHost } from '@/app/stories/[storyId]/voice-lab/voice-lab-host';
import {
  getRequestRole,
  getRequestStory,
  getRequestUser,
} from '@/app/stories/[storyId]/story-context';

/**
 * Story shell: the story bar and section navigation shared by every page under
 * /stories/<id>. Loads title, turn, spend and the member's role once per request (shared with the page through React.cache). Section
 * visibility depends on the role only.
 */
export default async function StoryLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = await params;
  const user = await getRequestUser();

  let story;
  try {
    story = await getRequestStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) {
      notFound();
    }
    throw error;
  }

  // Only the caller's own role is read (one row), not the member list. The spend
  // figure is decoration: if it fails the bar renders without it instead of
  // breaking every page under the story.
  const [role, costUsd] = await Promise.all([
    getRequestRole(storyId, user.id),
    getStoryCostUsd(storyId, user.id).catch((): number | null => null),
  ]);
  const sections = visibleStorySections(role);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <p className="truncate text-base font-semibold">{story.title}</p>
          {story.status === 'archived' && <Badge variant="secondary">Archived</Badge>}
        </div>
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted-foreground">
            Turn {story.currentTurn}
            {costUsd !== null && <> &middot; ${costUsd.toFixed(2)}</>}
          </p>
          {role !== null && <StoryToolsMenu storyId={storyId} />}
        </div>
      </div>
      <div className="mt-2 flex flex-1 flex-col md:flex-row md:gap-2 md:px-6">
        <StoryNav storyId={storyId} sections={sections} />
        <div className="flex min-w-0 flex-1 flex-col">
          {children}
          {(role === 'owner' || role === 'gm') && <VoiceLabHost key={storyId} storyId={storyId} storyTitle={story.title} />}
        </div>
      </div>
    </div>
  );
}
