'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { highlightNarrative } from '@/lib/search/highlight';
import { searchQuery } from '@/lib/search/text';
import { counterForQuery, scheduleHighlight } from '@/lib/search/debounce';

interface ReadingSearch {
  query: string;
  setQuery: (query: string) => void;
  jump: (id: string) => void;
  move: (direction: number) => void;
  current: number;
  total: number;
}
const ReadingSearchContext = createContext<ReadingSearch | null>(null);

export function useReadingSearch() {
  const value = useContext(ReadingSearchContext);
  if (!value) throw new Error('Chapter navigator requires ChapterReader');
  return value;
}

export function ChapterReader({ initialQuery, children }: { initialQuery: string; children: ReactNode }) {
  const [query, updateQuery] = useState(initialQuery);
  const [counter, setCounter] = useState({ query: searchQuery(initialQuery), current: 0, total: 0 });
  const normalizedQuery = searchQuery(query);
  const root = useRef<HTMLDivElement>(null);
  const groups = useRef<HTMLElement[][]>([]);
  const scannedQuery = useRef('');
  const position = useRef(-1);
  const pendingAnchor = useRef<string | null>(null);
  const arriving = useRef(true);

  const select = useCallback((index: number, scroll: boolean) => {
    const all = groups.current;
    if (!all.length) return;
    for (const mark of all[position.current] ?? []) delete mark.dataset.current;
    const next = ((index % all.length) + all.length) % all.length;
    position.current = next;
    for (const mark of all[next] ?? []) mark.dataset.current = 'true';
    setCounter({ query: scannedQuery.current, current: next + 1, total: all.length });
    if (scroll) all[next]?.[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, []);

  const jump = useCallback((id: string) => {
    const chapter = document.getElementById(id);
    chapter?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const index = groups.current.findIndex((group) => group[0] && chapter?.contains(group[0]));
    if (index >= 0) select(index, false);
    const url = new URL(window.location.href);
    url.hash = id;
    window.history.pushState(null, '', url);
  }, [select]);

  const setQuery = useCallback((value: string) => {
    updateQuery(value.slice(0, 300));
    const url = new URL(window.location.href);
    const normalized = searchQuery(value);
    setCounter((previous) => counterForQuery(previous, normalized));
    if (normalized) url.searchParams.set('q', normalized);
    else url.searchParams.delete('q');
    window.history.replaceState(null, '', url);
  }, []);

  useEffect(() => {
    const restore = () => {
      const restored = searchQuery(new URLSearchParams(window.location.search).get('q') ?? undefined);
      updateQuery(restored);
      setCounter((previous) => counterForQuery(previous, restored));
      pendingAnchor.current = window.location.hash.slice(1);
      // Also handles back/forward when only the chapter anchor changed.
      const chapter = document.getElementById(pendingAnchor.current);
      chapter?.scrollIntoView({ block: 'start' });
      const index = groups.current.findIndex((group) => group[0] && chapter?.contains(group[0]));
      if (index >= 0 && scannedQuery.current === restored) select(index, false);
    };
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [select]);

  useEffect(() => {
    if (!root.current) return;
    const element = root.current;
    let cleanup = () => {};
    const run = () => {
      const highlighted = highlightNarrative(element, normalizedQuery);
      cleanup = highlighted.cleanup;
      groups.current = highlighted.matches;
      scannedQuery.current = normalizedQuery;
      position.current = -1;
      setCounter({ query: normalizedQuery, current: 0, total: highlighted.matches.length });
      const anchor = pendingAnchor.current ?? window.location.hash.slice(1);
      pendingAnchor.current = null;
      const chapter = anchor ? document.getElementById(anchor) : null;
      const target = highlighted.matches.findIndex((group) => group[0] && chapter?.contains(group[0]));
      if (highlighted.matches.length) select(target >= 0 ? target : 0, false);
      if (arriving.current) chapter?.scrollIntoView({ block: 'start' });
      arriving.current = false;
    };
    const cancel = scheduleHighlight(normalizedQuery, arriving.current, run, () => {
      groups.current = [];
      position.current = -1;
      arriving.current = false;
    });
    return () => {
      cancel();
      groups.current = [];
      cleanup();
    };
  }, [normalizedQuery, children, select]);

  const visibleCounter = counterForQuery(counter, normalizedQuery);
  return <ReadingSearchContext.Provider value={{ query, setQuery, jump, move: (direction) => { if (visibleCounter.total) select(position.current + direction, true); }, current: visibleCounter.current, total: visibleCounter.total }}>
    <div ref={root} className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">{children}</div>
  </ReadingSearchContext.Provider>;
}
