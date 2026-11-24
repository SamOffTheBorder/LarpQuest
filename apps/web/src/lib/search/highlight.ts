import { matchRanges, type TextRange } from './text';

/** Project logical matches onto original text nodes, including inline markup. */
export function splitTextNodeRanges(chunks: string[], ranges: TextRange[]) {
  let offset = 0;
  return chunks.map((chunk) => {
    const start = offset;
    offset += chunk.length;
    return ranges.flatMap((range, matchIndex) => range.start < offset && range.end > start
      ? [{ start: Math.max(0, range.start - start), end: Math.min(chunk.length, range.end - start), matchIndex }]
      : []);
  });
}

export function highlightNarrative(root: HTMLElement, query: string) {
  const matches: HTMLElement[][] = [];
  const marks: HTMLElement[] = [];
  for (const prose of root.querySelectorAll<HTMLElement>('[data-search-prose]')) {
    const blocks = new Map<Element, { node: Text | null; text: string }[]>();
    const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode(node) {
        if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
        return (node as Element).tagName === 'BR' ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,textarea,[data-search-ignore]')) continue;
      const block = parent.closest('p,h1,h2,h3,h4,h5,h6,li,pre,td,th') ?? prose;
      const entries = blocks.get(block) ?? [];
      entries.push({ node: node.nodeType === Node.TEXT_NODE ? node as Text : null, text: node.nodeType === Node.TEXT_NODE ? node.textContent ?? '' : '\n' });
      blocks.set(block, entries);
    }
    for (const entries of blocks.values()) {
      const ranges = matchRanges(entries.map((entry) => entry.text).join(''), query);
      const groups = ranges.map((): HTMLElement[] => []);
      const splits = splitTextNodeRanges(entries.map((entry) => entry.text), ranges);
      entries.forEach(({ node, text }, index) => {
        const pieces = splits[index]!;
        if (!node || !pieces.length) return;
        const fragment = document.createDocumentFragment();
        let offset = 0;
        for (const piece of pieces) {
          fragment.append(document.createTextNode(text.slice(offset, piece.start)));
          const mark = document.createElement('mark');
          mark.dataset.searchMark = '';
          mark.className = 'rounded-sm bg-amber-300 text-zinc-950 data-[current=true]:outline data-[current=true]:outline-2 data-[current=true]:outline-amber-500 scroll-mt-48';
          mark.textContent = text.slice(piece.start, piece.end);
          fragment.append(mark);
          groups[piece.matchIndex]!.push(mark);
          marks.push(mark);
          offset = piece.end;
        }
        fragment.append(document.createTextNode(text.slice(offset)));
        node.replaceWith(fragment);
      });
      matches.push(...groups.filter((group) => group.length));
    }
  }
  return { matches, cleanup() {
    const parents = new Set<Node>();
    for (const mark of marks) {
      if (mark.parentNode) parents.add(mark.parentNode);
      mark.replaceWith(...mark.childNodes);
    }
    for (const parent of parents) parent.normalize();
  } };
}
