import { Lexer, type Token, type Tokens } from 'marked';
import { extractGmNotes } from '@/lib/markdown/gm-notes';
import { contextSnippets, matchRanges, type SnippetPart } from '@/lib/search/text';

// Extract display text, not HTML. Links contribute their labels, images alt text.
// Block separators prevent phrases matching across unrelated paragraphs.
function tokenText(token: Token): string {
  if (token.type === 'image') return token.text;
  if (token.type === 'blockquote') return (token as Tokens.Blockquote).tokens.map(tokenText).join('\n');
  if ('tokens' in token && Array.isArray(token.tokens)) return token.tokens.map(tokenText).join('');
  if (token.type === 'list') return (token as Tokens.List).items.map((item) => item.tokens.map(tokenText).join('\n')).join('\n');
  if (token.type === 'table') {
    const table = token as Tokens.Table;
    return [table.header, ...table.rows].map((row) => row.map((cell) => cell.tokens.map(tokenText).join('')).join('\n')).join('\n');
  }
  if (token.type === 'br' || token.type === 'space' || token.type === 'hr') return '\n';
  if (!('text' in token)) return '';
  const text = String(token.text);
  return token.type === 'code' || token.type === 'codespan' || token.type === 'html' ? text : decodeEntities(text);
}

function decodeEntities(text: string): string {
  const named: Record<string, string> = { amp: '&', AMP: '&', lt: '<', LT: '<', gt: '>', GT: '>', quot: '"', QUOT: '"', apos: "'", nbsp: '\u00a0' };
  const windows1252: Record<number, number> = {
    0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x192, 0x84: 0x201e, 0x85: 0x2026,
    0x86: 0x2020, 0x87: 0x2021, 0x88: 0x2c6, 0x89: 0x2030, 0x8a: 0x160,
    0x8b: 0x2039, 0x8c: 0x152, 0x8e: 0x17d, 0x91: 0x2018, 0x92: 0x2019,
    0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022, 0x96: 0x2013, 0x97: 0x2014,
    0x98: 0x2dc, 0x99: 0x2122, 0x9a: 0x161, 0x9b: 0x203a, 0x9c: 0x153,
    0x9e: 0x17e, 0x9f: 0x178,
  };
  // shortcut: other named references stay literal; use a full HTML decoder if parity must cover them.
  return text.replace(/&(#(?:[xX][\da-fA-F]+|\d+)|amp|AMP|lt|LT|gt|GT|quot|QUOT|apos|nbsp);/g, (original, entity: string) => {
    if (!entity.startsWith('#')) return named[entity] ?? original;
    const code = entity[1]?.toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '\ufffd';
    return String.fromCodePoint(windows1252[code] ?? code);
  });
}

export function narrativeSearchText(prose: string): { text: string; heading: string | null } {
  const tokens = Lexer.lex(extractGmNotes(prose).cleanedProse);
  const heading = tokens.find((token) => token.type === 'heading');
  return {
    text: tokens.map(tokenText).join('\n'),
    heading: heading ? tokenText(heading).trim() : null,
  };
}

export interface ChapterSnippetResult {
  /** Snippets safe to show the viewer, or null when the hit must be dropped. */
  snippets: SnippetPart[][] | null;
  hitCount: number;
}

/**
 * Snippets for a chapter hit, built only from GM-note-stripped text (and the
 * summary). Never derived from raw prose and never from the database headline,
 * which can quote a GM note. Returns `snippets: null` when the only literal
 * matches sit inside GM notes, so the hit is dropped for a non-GM viewer.
 */
export function playerSafeChapterSnippets(prose: string, summary: string | null, query: string): ChapterSnippetResult {
  const { text } = narrativeSearchText(prose);
  const hitCount = matchRanges(text, query).length;
  const prosePart = contextSnippets(text, query);
  if (prosePart.length) return { snippets: prosePart, hitCount };
  const summaryPart = summary ? contextSnippets(summary, query) : [];
  if (summaryPart.length) return { snippets: summaryPart, hitCount };
  // Literal matches exist only inside GM notes: drop the hit.
  const noteText = extractGmNotes(prose).notes.map((note) => note.text).join('\n');
  if (matchRanges(noteText, query).length > 0) return { snippets: null, hitCount };
  // Word-variant match (FTS stemming): neutral lead-in of the stripped text, no highlight.
  const lead = text.trim().slice(0, 200);
  if (!lead) return { snippets: null, hitCount };
  return { snippets: [[{ text: `${lead}${text.trim().length > 200 ? '…' : ''}`, highlighted: false }]], hitCount };
}
