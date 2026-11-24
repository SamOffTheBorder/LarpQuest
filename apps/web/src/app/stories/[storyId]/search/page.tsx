import Link from 'next/link';
import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { holdsRole } from '@/lib/engine/membership';
import { searchStory } from '@/lib/engine/search';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { chapterSearchHref, resultFilter, searchQuery, type SnippetPart } from '@/lib/search/text';

/**
 * `ts_headline` marks matched terms with literal `<b>...</b>` around
 * otherwise-unescaped chapter/entity text — story content a player wrote,
 * not something we can trust as safe HTML. This splits on that fixed
 * delimiter and renders each piece as plain React text (auto-escaped),
 * re-inserting only a real `<b>` element for the matched spans, so no
 * story-authored text is ever interpreted as markup.
 */
function renderSnippet(parts: SnippetPart[]) {
  return parts.map((part, index) => part.highlighted
    ? <b key={index} className="font-semibold text-foreground">{part.text}</b>
    : <span key={index}>{part.text}</span>);
}

export default async function SearchPage({
  params,
  searchParams,
}: {
  params: Promise<{ storyId: string }>;
  searchParams: Promise<{ q?: string | string[]; kind?: string | string[] }>;
}) {
  const { storyId } = await params;
  const { q, kind } = await searchParams;
  const user = await requireUser();

  let story;
  try {
    story = await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) {
      notFound();
    }
    throw error;
  }

  const query = searchQuery(q);
  const filter = resultFilter(kind);
  const results = query.length > 0 ? await searchStory(storyId, query, { isGM: await holdsRole(storyId, user.id, ['owner', 'gm']) }) : [];
  const filtered = filter === 'all' ? results : results.filter((result) => result.kind === filter);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold sm:text-2xl">{story.title} — Search</h1>
        <Link href={`/stories/${storyId}`} className={buttonVariants({ variant: 'outline' })}>
          Back to story
        </Link>
      </div>

      <form className="flex gap-2">
        <input type="hidden" name="kind" value={filter} />
        <Input type="search" name="q" defaultValue={query} maxLength={300} aria-label="Search chapters and entities" placeholder="Search chapters and entities…" autoFocus />
      </form>

      <nav aria-label="Result type" className="flex gap-2">
        {(['all', 'chapter', 'entity'] as const).map((value) => <Link key={value}
          href={`?${new URLSearchParams({ q: query, kind: value })}`} aria-current={filter === value ? 'page' : undefined}
          className={buttonVariants({ variant: filter === value ? 'default' : 'outline', size: 'sm' })}>
          {value === 'all' ? 'All' : value === 'chapter' ? 'Chapters' : 'Entities'} ({results.filter((result) => value === 'all' || result.kind === value).length})
        </Link>)}
      </nav>

      {query.length === 0 ? (
        <p className="text-sm text-muted-foreground">Search across this story&apos;s chapters and entities.</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">No matches for &ldquo;{query}&rdquo;.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((result) => (
            <Card key={`${result.kind}-${result.id}`}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-normal uppercase text-muted-foreground">
                    {result.kind}
                  </span>
                  {result.kind === 'entity' ? (
                    <Link href={`/stories/${storyId}/entities/${result.id}`} className="hover:underline">
                      {result.title}
                    </Link>
                  ) : (
                    <Link href={chapterSearchHref(storyId, result.turnNumber!, query)} className="hover:underline">
                      {result.title}
                    </Link>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {result.kind === 'chapter' && <p className="mb-2 text-xs text-muted-foreground">{result.hitCount} literal prose hits{result.hitCount === 0 ? ' — matches summary or word variants' : ''}</p>}
                <div className="space-y-3">{result.snippets.map((snippet, index) => <p key={index} className="text-sm text-muted-foreground">{renderSnippet(snippet)}</p>)}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
}
