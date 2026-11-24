export interface TextRange { start: number; end: number }
export interface SnippetPart { text: string; highlighted: boolean }

export function searchQuery(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] ?? '' : value ?? '').trim().slice(0, 300);
}

export function resultFilter(value: string | string[] | undefined): 'all' | 'chapter' | 'entity' {
  const first = Array.isArray(value) ? value[0] : value;
  return first === 'chapter' || first === 'entity' ? first : 'all';
}

/** Positive web-search words/phrases; FTS stemming remains a server concern. */
export function queryTerms(query: string): string[] {
  const terms: string[] = [];
  for (const token of query.matchAll(/-?"([^"]+)"|\S+/g)) {
    const raw = token[0];
    if (raw.startsWith('-') || raw === 'OR') continue;
    if (token[1]) terms.push(token[1]);
    else terms.push(...(raw.match(/[\p{L}\p{N}_]+(?:['’-][\p{L}\p{N}_]+)*/gu) ?? []));
  }
  return [...new Set(terms.map((term) => term.toLowerCase()))].sort((a, b) => b.length - a.length);
}

export function matchRanges(text: string, query: string): TextRange[] {
  const terms = queryTerms(query);
  if (terms.length === 0) return [];
  const pattern = new RegExp(terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'giu');
  return Array.from(text.matchAll(pattern), (match) => ({ start: match.index, end: match.index + match[0].length }));
}

export function splitMatches(text: string, ranges: TextRange[]): SnippetPart[] {
  const parts: SnippetPart[] = [];
  let offset = 0;
  for (const range of ranges) {
    if (range.start > offset) parts.push({ text: text.slice(offset, range.start), highlighted: false });
    parts.push({ text: text.slice(range.start, range.end), highlighted: true });
    offset = range.end;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset), highlighted: false });
  return parts;
}

/** ts_headline's fixed delimiters become tokens, never trusted HTML. */
export function headlineParts(snippet: string): SnippetPart[] {
  let highlighted = false;
  return snippet.split(/(<b>|<\/b>)/).flatMap((part) => {
    if (part === '<b>' || part === '</b>') {
      highlighted = part === '<b>';
      return [];
    }
    return part ? [{ text: part, highlighted }] : [];
  });
}

export function contextSnippets(text: string, query: string): SnippetPart[][] {
  const ranges = matchRanges(text, query);
  const windows: TextRange[] = [];
  for (const range of ranges) {
    const last = windows[windows.length - 1];
    if (last && range.start < last.end) continue;
    windows.push({ start: Math.max(0, range.start - 85), end: Math.min(text.length, range.end + 130) });
    if (windows.length === 3) break;
  }
  return windows.map(({ start, end }) => {
    const excerpt = `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
    return splitMatches(excerpt, matchRanges(excerpt, query));
  });
}

export function chapterSearchHref(storyId: string, turn: number, query: string): string {
  const params = new URLSearchParams();
  if (query) params.set('q', query);
  return `/stories/${storyId}/chapters${params.size ? `?${params}` : ''}#chapter-${turn}`;
}

export function groupResults<T extends { kind: string; id: string; snippets: SnippetPart[][] }>(results: T[]): T[] {
  const groups = new Map<string, T>();
  for (const result of results) {
    const key = `${result.kind}:${result.id}`;
    const existing = groups.get(key);
    if (!existing) groups.set(key, { ...result, snippets: [...result.snippets] });
    else {
      const seen = new Set(existing.snippets.map((snippet) => JSON.stringify(snippet)));
      existing.snippets = [...existing.snippets, ...result.snippets.filter((snippet) => !seen.has(JSON.stringify(snippet)))].slice(0, 3);
    }
  }
  return [...groups.values()];
}
