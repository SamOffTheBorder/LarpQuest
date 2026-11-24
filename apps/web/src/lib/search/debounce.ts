export const SEARCH_DEBOUNCE_MS = 300;

export interface SearchCounter { query: string; current: number; total: number }

export function counterForQuery(counter: SearchCounter, query: string): SearchCounter {
  return counter.query === query ? counter : { query, current: 0, total: 0 };
}

/** Cancel pending work on each change; the first nonempty pass may run immediately. */
export function scheduleHighlight(query: string, immediate: boolean, scan: () => void, clear: () => void) {
  if (!query) {
    clear();
    return () => {};
  }
  if (immediate) {
    scan();
    return () => {};
  }
  const timer = setTimeout(scan, SEARCH_DEBOUNCE_MS);
  return () => clearTimeout(timer);
}
