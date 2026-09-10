import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { requireRole, InsufficientRoleError } from '@/lib/engine/membership';
import { getStory, StoryNotFoundError } from '@/lib/engine/stories';
import { VoiceLabWorkspace } from './workspace';
import { buttonVariants } from '@/components/ui/button';

export default async function VoiceLabPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUser();
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const story = await getStory(storyId, user.id);
    return <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4 sm:p-6"><div><Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>Back to story</Link></div><VoiceLabWorkspace storyId={storyId} storyTitle={story.title} /></main>;
  } catch (error) {
    if (error instanceof StoryNotFoundError || error instanceof InsufficientRoleError) notFound();
    throw error;
  }
}
