import { NextResponse } from 'next/server';
import { requireUserForApi } from '@/lib/auth';
import { requireRole } from '@/lib/engine/membership';
import { getStory } from '@/lib/engine/stories';
import { listEntities } from '@/lib/engine/entities';
import { buildSnapshotCharactersWithFallback, resolveSnapshotCast } from '@/lib/voice-lab/cast';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/engine/character-refs';
import { voiceCastRepo } from '@/lib/voice-lab/cast-repo';

export async function GET(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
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
    const chapterId = new URL(request.url).searchParams.get('chapterId');
    let speakerTags: unknown = null;
    // A malformed id would fail the uuid cast and 404 the whole snapshot; ignore it instead.
    if (chapterId && isUuid(chapterId)) {
      const supabase = await createClient();
      const { data, error } = await supabase.from('chapters').select('speaker_tags').eq('story_id', storyId).eq('id', chapterId).maybeSingle();
      if (error) throw error;
      speakerTags = data?.speaker_tags ?? null;
    }
    // INTERIM (voice-lab-revamp 1.4): no cast table or an empty cast falls back to every active character.
    return NextResponse.json({ storyId, title: story.title, syncedAt: new Date().toISOString(), characters: buildSnapshotCharactersWithFallback(entities, castIds), speakerTags });
  } catch {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
}
