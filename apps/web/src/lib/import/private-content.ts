import { Lexer, type Token, type Tokens } from 'marked';

export interface PrivateContentResult {
  markdown: string;
  removedSections: string[];
}

/** Drop private Markdown blocks before any player-readable or archival sink. */
export function stripPrivateSections(body: string, sheet = false): PrivateContentResult {
  const removed = new Set<string>();
  const marker = /\bgm-private\b/iu;
  const safeHeading = (heading: string) => marker.test(heading) ? '[private section]' : heading;
  // The lexer bounds the list; retain its source indentation and public child blocks.
  const sheetItem = (raw: string): string => {
    const lines = raw.split('\n');
    const visible: string[] = [];
    const bullet = /^(\s*)(?:[-+*]|\d+[.)])\s+/u;
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index]!;
      const match = marker.exec(line);
      if (match === null) { visible.push(line); continue; }
      const prefix = line.slice(0, match.index).trimEnd();
      const itemStart = bullet.exec(line);
      const privateItem = itemStart !== null && !/[\p{L}\p{N}]/u.test(prefix.slice(itemStart[0].length));
      if (!privateItem && /[\p{L}\p{N}]/u.test(prefix)) visible.push(prefix);
      // Continuation lines belong to the private tail; a public child is its own block.
      while (index + 1 < lines.length) {
        const next = bullet.exec(lines[index + 1]!);
        if (next !== null && (!privateItem || next[1]!.length <= itemStart![1]!.length)) break;
        index++;
      }
    }
    const content = visible.join('\n');
    return content && raw.endsWith('\n') && !content.endsWith('\n') ? content + '\n' : content;
  };
  const filter = (tokens: Token[], parent: string): string => {
    let heading = parent;
    let privateDepth: number | null = null;
    let privateLabel = false;
    const kept: Token[] = [];
    for (const [index, token] of tokens.entries()) {
      if (token.type === 'heading') {
        if (privateDepth !== null && token.depth <= privateDepth) privateDepth = null;
        privateLabel = false;
        if (privateDepth === null) heading = safeHeading(token.text);
        if (marker.test(token.text) || (sheet && /awakening condition/iu.test(token.text))) {
          removed.add(heading);
          privateDepth ??= token.depth;
        }
      }
      if (privateDepth !== null) continue;
      const label = token.type === 'paragraph' ? /^\*\*([^*]+)\*\*/u.exec(token.text) : null;
      if (label !== null) privateLabel = false;
      if (privateLabel) continue;
      if (token.type === 'list') {
        let raw = token.raw;
        for (const item of token.items) {
          if (marker.test(item.raw)) {
            removed.add(heading);
            raw = raw.replace(item.raw, () => sheet ? sheetItem(item.raw) : '');
          }
        }
        if (raw.trim()) kept.push({ ...token, raw });
      } else if (token.type === 'blockquote') {
        if (!marker.test(token.raw)) { kept.push(token); continue; }
        const content = filter(token.tokens ?? [], heading);
        if (content.trim()) kept.push({ ...token, raw: content.split('\n').map((line) => `> ${line}`).join('\n') + '\n\n' });
      } else if (marker.test(token.raw)) {
        removed.add(heading);
        if (sheet && (token.type === 'paragraph' || token.type === 'text')) {
          const prefix = token.raw.slice(0, marker.exec(token.raw)!.index).trimEnd();
          if (/[\p{L}\p{N}]/u.test(prefix)) kept.push({ ...token, raw: prefix + token.raw.match(/\n*$/u)![0] });
          continue;
        }
        const nextBlock = tokens.slice(index + 1).find((next) => next.type !== 'space');
        const audienceList = label !== null && /player-facing\s+(?:vs\.?|versus)\s+gm-private/iu.test(label[1]!)
          && nextBlock?.type === 'list'
          && nextBlock.items.some((item: Tokens.ListItem) => /^\*\*player-facing\b/iu.test(item.text))
          && nextBlock.items.some((item: Tokens.ListItem) => /^\*\*gm-private\b/iu.test(item.text));
        privateLabel = label !== null && marker.test(label[1]!) && !audienceList;
      } else kept.push(token);
    }
    // Do not leave a heading-only section looking like a usable public rule.
    return kept.filter((token, index) => {
      if (token.type !== 'heading') return true;
      const boundary = kept.findIndex((next, nextIndex) => nextIndex > index && next.type === 'heading' && next.depth <= token.depth);
      return kept.slice(index + 1, boundary < 0 ? undefined : boundary)
        .some((next) => !['heading', 'space', 'hr'].includes(next.type));
    }).map((token) => token.raw).join('');
  };
  const markdown = filter(Lexer.lex(body, { gfm: true }), '(preamble)').trim();
  return { markdown: sheet ? markdown.replace(/\n{3,}/gu, '\n\n') : markdown, removedSections: [...removed] };
}
