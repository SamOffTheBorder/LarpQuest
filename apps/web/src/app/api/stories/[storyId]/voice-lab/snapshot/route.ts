import { NextResponse } from 'next/server';
import { requireUserForApi } from '@/lib/auth';
import { requireRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { listEntities } from '@/lib/engine/entities';

const VOICE_LAB_DESCRIPTION_LIMIT = 2_000;

function voiceLabDescription(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length === 0) return undefined;
  if (value.length <= VOICE_LAB_DESCRIPTION_LIMIT) return value;

  const marker = '\n\n[Description continues on the StoryForge entity tab.]';
  return `${value.slice(0, VOICE_LAB_DESCRIPTION_LIMIT - marker.length)}${marker}`;
}

export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUserForApi();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const [story, entities] = await Promise.all([getStory(storyId, user.id), listEntities(storyId, user.id)]);
    return NextResponse.json({ storyId, title: story.title, syncedAt: new Date().toISOString(), characters: entities.filter((entity) => entity.status !== 'archived' && entity.type.trim().toLowerCase() === 'character').map((entity) => ({ entityId: entity.id, name: entity.name, description: voiceLabDescription(entity.data.description), type: 'character', updatedAt: entity.updatedAt })) });
  } catch {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
}
