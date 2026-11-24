import { NextResponse } from 'next/server';
import { requireUserForApi } from '@/lib/auth';
import { requireRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { listEntities } from '@/lib/engine/entities';
import { buildSnapshotCharactersWithFallback, resolveSnapshotCast } from '@/lib/voice-lab/cast';
import { voiceCastRepo } from '@/lib/voice-lab/cast-repo';

export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUserForApi();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const [story, entities, castIds] = await Promise.all([
      getStory(storyId, user.id),
      listEntities(storyId, user.id),
      resolveSnapshotCast(() => voiceCastRepo.listCastEntityIds(storyId)),
    ]);
    // INTERIM (voice-lab-revamp 1.4): no cast table or an empty cast falls back to every active character.
    return NextResponse.json({ storyId, title: story.title, syncedAt: new Date().toISOString(), characters: buildSnapshotCharactersWithFallback(entities, castIds) });
  } catch {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
}
