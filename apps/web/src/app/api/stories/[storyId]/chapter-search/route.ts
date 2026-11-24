import { requireUserForApi } from '@/lib/auth';
import { holdsRole } from '@/lib/engine/membership';
import { searchStory, SearchForbiddenError } from '@/lib/engine/search';
import { searchQuery } from '@/lib/search/text';

export async function GET(request: Request, { params }: { params: Promise<{ storyId: string }> }) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const user = await requireUserForApi();
  if (!user) return Response.json({ error: 'Sign in to search.' }, { status: 401, headers });
  const { storyId } = await params;
  const query = searchQuery(new URL(request.url).searchParams.get('q') ?? undefined);
  try {
    const results = await searchStory(storyId, query, { isGM: await holdsRole(storyId, user.id, ['owner', 'gm']) });
    // No prose or entity data is sent to the chapter sidebar.
    return Response.json({ results: results.filter((result) => result.kind === 'chapter').map(({ id, turnNumber, hitCount }) => ({ id, turnNumber, hitCount })) }, { headers });
  } catch (error) {
    return Response.json({ error: error instanceof SearchForbiddenError ? 'You cannot search this story.' : 'Search failed. Please try again.' },
      { status: error instanceof SearchForbiddenError ? 403 : 500, headers });
  }
}
