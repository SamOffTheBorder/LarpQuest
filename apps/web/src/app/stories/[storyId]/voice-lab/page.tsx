import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { requireRole, InsufficientRoleError } from '@/lib/engine/membership';
import { getStory, StoryNotFoundError } from '@/lib/engine/stories';

export default async function VoiceLabPage({ params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUser();
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    await getStory(storyId, user.id);
    // The workspace is hosted by the story layout (VoiceLabHost) so it survives section navigation; this page only gates the role.
    return <div data-voice-lab-slot />;
  } catch (error) {
    if (error instanceof StoryNotFoundError || error instanceof InsufficientRoleError) notFound();
    throw error;
  }
}
