import { NextResponse } from 'next/server';
import { requireUserForApi } from '@/lib/auth';
import { requireRole } from '@/lib/engine/membership';
import { loadVoiceLabChapterImages } from '@/app/stories/[storyId]/chapter-images-data';

/** Owner/GM only: the latest image batch per chapter, for the Voice Lab player. */
export async function GET(_request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const { storyId } = await params;
  const user = await requireUserForApi();
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try {
    await requireRole(storyId, user.id, ['owner', 'gm']);
    const chapters = await loadVoiceLabChapterImages({ storyId, userId: user.id });
    return NextResponse.json({ storyId, chapters }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'not found' }, { status: 404 });
  }
}
