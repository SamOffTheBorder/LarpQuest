"use client";

import { useEffect, useState } from "react";
import Link from 'next/link';
import { useReadingSearch } from './chapter-reader';
import { searchQuery } from '@/lib/search/text';
import { SEARCH_DEBOUNCE_MS } from '@/lib/search/debounce';
import { Input } from '@/components/ui/input';

/**
 * Sticky chapter navigator for the story page.
 *
 * The chapter list can get very long, and the only way to reach an early
 * chapter was to scroll the whole way. This gives a persistent jump list:
 * a sticky sidebar on wide screens, a sticky collapsible bar on narrow ones.
 * The entry for the chapter currently in the viewport is highlighted, tracked
 * with an IntersectionObserver over the `#chapter-<n>` anchors the page
 * renders — no scroll-position math, no effect on server rendering.
 */

export interface ChapterNavItem {
  id: string;
  turnNumber: number;
}

interface ChapterHit { id: string; turnNumber: number; hitCount: number }

export function ChapterNav({ chapters, storyId }: { chapters: ChapterNavItem[]; storyId: string }) {
  const reading = useReadingSearch();
  const query = searchQuery(reading.query);
  const [response, setResponse] = useState<{ query: string; hits: ChapterHit[]; error: string | null } | null>(null);
  const [retry, setRetry] = useState(0);
  const [activeTurn, setActiveTurn] = useState<number | null>(
    chapters[0]?.turnNumber ?? null,
  );
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    let cancelled = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const debounce = setTimeout(async () => {
      setResponse(null);
      timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const result = await fetch(`/api/stories/${storyId}/chapter-search?${new URLSearchParams({ q: query })}`, { signal: controller.signal, cache: 'no-store' });
        if (!result.ok) throw new Error('Search failed');
        const data = await result.json() as { results: ChapterHit[] };
        if (!cancelled) setResponse({ query, hits: data.results, error: null });
      } catch {
        if (!cancelled) setResponse({ query, hits: [], error: 'Search failed. Please try again.' });
      } finally {
        clearTimeout(timeout);
      }
    }, SEARCH_DEBOUNCE_MS);
    return () => { cancelled = true; clearTimeout(debounce); clearTimeout(timeout); controller.abort(); };
  }, [query, storyId, retry]);

  const current = response?.query === query ? response : null;
  const counts = new Map(current?.hits.map((hit) => [hit.turnNumber, hit.hitCount]));
  const visibleChapters = query ? chapters.filter((chapter) => counts.has(chapter.turnNumber)) : chapters;
  const searchControls = <ChapterSearchControls reading={reading} storyId={storyId} query={query} />;
  const status = query ? <div role="status" className="px-3 py-2 text-xs text-muted-foreground">
    {!current ? 'Searching…' : current.error ? <>{current.error} <button type="button" className="underline" onClick={() => { setResponse(null); setRetry((value) => value + 1); }}>Retry</button></> : `${visibleChapters.length} matching chapters`}
  </div> : null;

  useEffect(() => {
    if (chapters.length === 0) return;

    const seen = new Map<number, number>(); // turnNumber -> intersectionRatio

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const turn = Number(entry.target.getAttribute("data-turn"));
          if (entry.isIntersecting) {
            seen.set(turn, entry.intersectionRatio);
          } else {
            seen.delete(turn);
          }
        }
        if (seen.size > 0) {
          // The topmost chapter that is currently on screen wins.
          const topmost = [...seen.keys()].sort((a, b) => b - a)[0];
          if (topmost !== undefined) setActiveTurn(topmost);
        }
      },
      { rootMargin: "-96px 0px -60% 0px", threshold: [0, 0.1, 0.5, 1] },
    );

    for (const chapter of chapters) {
      const el = document.getElementById(chapter.id);
      if (el !== null) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [chapters]);

  if (chapters.length === 0) return null;

  const jump = (id: string) => {
    reading.jump(id);
    setOpen(false);
  };

  return (
    <>
      {/* Wide screens: sticky sidebar rail. */}
      <div className="sticky top-24 hidden w-56 shrink-0 self-start rounded-md border bg-card lg:block">
        {searchControls}
        <div className="border-b px-3 py-2 text-sm font-semibold text-foreground">
          Chapters
        </div>
        {status}
        <nav
          aria-label="Chapters"
          className="max-h-[calc(100vh-11rem)] overflow-y-auto p-2"
        >
        <ul className="flex flex-col">
          {visibleChapters.map((chapter) => (
            <li key={chapter.id}>
              <button
                type="button"
                onClick={() => jump(chapter.id)}
                aria-current={
                  activeTurn === chapter.turnNumber ? "true" : undefined
                }
                className={[
                  "w-full rounded px-2 py-1 text-left text-sm transition-colors",
                  activeTurn === chapter.turnNumber
                    ? "bg-primary/10 font-medium text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                ].join(" ")}
              >
                Chapter {chapter.turnNumber}
                {query && <span className="ml-1 text-xs text-muted-foreground">({counts.get(chapter.turnNumber)} hits)</span>}
              </button>
            </li>
          ))}
        </ul>
        </nav>
      </div>

      {/* Narrow screens: sticky collapsible bar that follows the scroll. */}
      <div className="sticky top-20 z-20 lg:hidden">
        <div className="rounded-md border bg-card/95 shadow-sm backdrop-blur">
          {searchControls}
          {status}
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium"
          >
            <span>
              {activeTurn !== null ? `Chapter ${activeTurn}` : "Chapters"}
              <span className="ml-2 font-normal text-muted-foreground">
                {chapters.length} total
              </span>
            </span>
            <ChevronIcon open={open} />
          </button>
          {open && (
            <ul className="max-h-64 overflow-y-auto border-t p-1">
              {visibleChapters.map((chapter) => (
                <li key={chapter.id}>
                  <button
                    type="button"
                    onClick={() => jump(chapter.id)}
                    aria-current={
                      activeTurn === chapter.turnNumber ? "true" : undefined
                    }
                    className={[
                      "w-full rounded px-2 py-1.5 text-left text-sm transition-colors",
                      activeTurn === chapter.turnNumber
                        ? "bg-primary/10 font-medium text-primary"
                        : "hover:bg-muted",
                    ].join(" ")}
                  >
                    Chapter {chapter.turnNumber}
                    {query && <span className="ml-1 text-xs text-muted-foreground">({counts.get(chapter.turnNumber)} hits)</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

function ChapterSearchControls({ reading, storyId, query }: { reading: ReturnType<typeof useReadingSearch>; storyId: string; query: string }) {
  return <div className="space-y-2 border-b p-2">
    <label className="block text-xs font-medium">Search chapters
      <Input type="search" value={reading.query} maxLength={300} placeholder="Find in chapters…" className="mt-1"
        onChange={(event) => reading.setQuery(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); reading.move(event.shiftKey ? -1 : 1); } }} />
    </label>
    {query && <>
      <div className="flex items-center justify-between gap-1 text-xs">
        <span role="status">Match {reading.current} of {reading.total}</span>
        <button type="button" aria-label="Previous match" title="Shift+Enter" disabled={!reading.total} onClick={() => reading.move(-1)} className="rounded border px-2 py-1 disabled:opacity-40">↑</button>
        <button type="button" aria-label="Next match" title="Enter" disabled={!reading.total} onClick={() => reading.move(1)} className="rounded border px-2 py-1 disabled:opacity-40">↓</button>
        <button type="button" onClick={() => reading.setQuery('')} className="underline">Clear</button>
      </div>
      <p className="text-xs text-muted-foreground">Counts are literal prose hits. Search also finds summary and word variants.</p>
      <Link href={`/stories/${storyId}/search?${new URLSearchParams({ q: query })}`} className="block text-xs underline">All search results</Link>
    </>}
  </div>;
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
