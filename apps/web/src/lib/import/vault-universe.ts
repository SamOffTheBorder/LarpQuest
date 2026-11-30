/**
 * Universe-only import from an Obsidian-style vault folder: scan, classify
 * public vs private text, and build the universe version input. No story,
 * entity or chapter is involved, and this module never writes anything.
 *
 * Public/private rule (same "secret" detection as import-reference-images.mjs):
 * everything from the first line that says "secret" (any spelling a reader would
 * see as the word) goes to the private canon bible; a note whose front matter marks
 * it GM/private, or whose front matter fence never closes, is private as a whole.
 * Public text is also passed through `stripPrivateSections` (gm-private markers).
 *
 * Rules notes (01 How We Play) feed canon only: `buildCampaignValidationRules`
 * turns every section into a warn-level rule from campaign rule files, which is
 * not appropriate for free-form vault prose, so no validation rules are created.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { bodyMentionsSecret, cutLine, frontMatterInfo, mentionsSecret } from '../../../scripts/import-reference-images.mjs';
import { stripPrivateSections } from './private-content';

export const DEFAULT_VAULT_EXCLUDES: readonly string[] = [
  '04 Characters',
  '05 Chapters',
  '06 Images',
  '07 Notebooks',
  'Attachments',
  'Templates',
  '.obsidian',
];

const LINE_BREAK = /\r\n|\r|\n/;
// Keys are normalised (lower-case, spaces/underscores/hyphens removed) before lookup.
const normaliseKey = (key: string): string => key.trim().toLowerCase().replace(/[\s_-]+/gu, '');
const PRIVATE_FLAG_KEYS = new Set(['gm', 'gmonly', 'private', 'secret', 'gmprivate', 'hidden']);
/** Keys where an explicit false means the note must not be public. */
const FALSE_FLAG_KEYS = new Set(['publish', 'playerfacing']);
const FALSE_ONLY = /^(false|no|off|0)$/iu;
const PRIVATE_VALUE_KEYS = new Set(['visibility', 'audience', 'access', 'tags', 'tag', 'type', 'category', 'status', 'privacy']);
const PRIVATE_WORD = /(^|[^a-z0-9])(gm|gm[-_ ]?only|gm[-_ ]?private|private|secret|hidden)([^a-z0-9]|$)/i;
const FALSY = /^(false|no|off|0|null|~|)$/i;

export interface VaultUniverseOptions {
  /** Folder prefixes (relative to the vault root, forward slashes) that are skipped. */
  excludes: readonly string[];
  /** Literal terms; any block that mentions one is dropped from both public and private text. */
  excludeTerms?: readonly string[];
  /** Like `excludeTerms` but case-sensitive, and `-` is not a separator between words. */
  excludeTermsExact?: readonly string[];
}

/** Counts only; never any dropped text. */
export interface TermFilterReport {
  terms: string[];
  exactTerms: string[];
  /** Terms given as both normal and exact (the normal one is kept). Count only. */
  overlap: number;
  perTerm: Record<string, number>;
  perNote: { path: string; dropped: number }[];
}

export interface VaultNoteSplit {
  publicText: string;
  privateText: string;
  /** Why the whole note, or its tail, is private; null when fully public. */
  reason: 'none' | 'secret-line' | 'front-matter-private' | 'unclosed-front-matter';
  /** True only when `privateText` begins with the note's own closed front matter. */
  privateHasFrontMatter: boolean;
}

export interface VaultFileReport {
  path: string;
  publicChars: number;
  privateChars: number;
}

export interface VaultScan {
  included: VaultFileReport[];
  excluded: { path: string; reason: 'folder' | 'non-markdown' }[];
  canonBible: Record<string, string>;
  privateCanon: Record<string, string>;
  /** Present only when at least one --exclude-term was given. */
  termFilter?: TermFilterReport;
}

const normPath = (path: string): string => path.replaceAll('\\', '/');

function isExcludedFolder(relPath: string, excludes: readonly string[]): boolean {
  const lower = relPath.toLowerCase();
  return excludes.some((raw) => {
    const prefix = normPath(raw).replace(/\/+$/u, '').replace(/\/\*\*$/u, '').toLowerCase();
    return prefix !== '' && (lower === prefix || lower.startsWith(`${prefix}/`));
  });
}

function frontMatterMarksPrivate(fmLines: readonly string[]): boolean {
  let currentKey = '';
  for (const raw of fmLines) {
    const match = /^\s*["']?([A-Za-z0-9_-][A-Za-z0-9 _-]*?)["']?\s*:\s*(.*)$/u.exec(raw);
    if (match !== null) {
      currentKey = normaliseKey(match[1]!);
      const value = match[2]!.trim().replace(/^["']|["']$/gu, '');
      if (PRIVATE_FLAG_KEYS.has(currentKey) && !FALSY.test(value)) return true;
      if (FALSE_FLAG_KEYS.has(currentKey) && FALSE_ONLY.test(value)) return true;
      if (PRIVATE_VALUE_KEYS.has(currentKey) && PRIVATE_WORD.test(value)) return true;
    } else if (/^\s*-\s+/u.test(raw) && PRIVATE_VALUE_KEYS.has(currentKey) && PRIVATE_WORD.test(raw.replace(/^\s*-\s+/u, ''))) {
      return true;
    }
  }
  return false;
}

const COMMENT = /%%[\s\S]*?(?:%%|$)|<!--[\s\S]*?(?:-->|$)/gu;
const GM_CALLOUT = /^\s*>[\s>]*\[!(?:gm|secret|private)[^\]]*\]/iu;
const GM_INLINE_FIELD = /(^|[^A-Za-z0-9])gm(?:[\s_-]*notes?)?\s*::/iu;
const GM_PRIVATE_MARKER = /\bgm-private\b/iu;

/** Delimiters stripped, then the same checks as a note body: line, joined text and letter-spaced spellings. */
function commentInnerMentionsSecret(comment: string): boolean {
  const inner = comment.replace(/^(?:%%|<!--)|(?:%%|-->)$/gu, '');
  // A leading --- would be read as front matter by bodyMentionsSecret, so guard it with a prefix line.
  return mentionsSecret(inner) || inner.split(LINE_BREAK).some((line) => mentionsSecret(line))
    || bodyMentionsSecret(['x', ...inner.split(LINE_BREAK)]);
}

/**
 * Remove Obsidian and HTML comments (unclosed ones run to the end of the note). A comment that is itself
 * a privacy marker leaves that marker word behind (fails closed), and its line breaks are kept so line
 * positions do not shift.
 */
function extractComments(markdown: string): { text: string; comments: string[] } {
  const comments: string[] = [];
  const text = markdown.replace(COMMENT, (match) => {
    comments.push(match);
    const secret = mentionsSecret(match) || match.split(LINE_BREAK).some((line) => mentionsSecret(line))
      || commentInnerMentionsSecret(match);
    const stub = `${secret ? ' secret ' : ''}${GM_PRIVATE_MARKER.test(match) ? ' gm-private ' : ''}`;
    return stub + '\n'.repeat(match.split(LINE_BREAK).length - 1);
  });
  return { text, comments };
}

/** Move [!gm]/[!secret]/[!private] callout blocks (to the next blank line) and gm:: lines out of public lines. */
function extractMarkedLines(lines: readonly string[]): { kept: string[]; moved: string[] } {
  const kept: string[] = [];
  const moved: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (GM_CALLOUT.test(line)) {
      moved.push(line);
      while (i + 1 < lines.length && lines[i + 1]!.trim() !== '') moved.push(lines[++i]!);
    } else if (GM_INLINE_FIELD.test(line)) moved.push(line);
    else kept.push(line);
  }
  return { kept, moved };
}

/** Split one note into public and private text. Pure. */
export function splitVaultNote(original: string): VaultNoteSplit {
  const { text: markdown, comments } = extractComments(original);
  const split = splitCleanNote(markdown, original);
  if (comments.length === 0 || split.reason === 'unclosed-front-matter' || split.reason === 'front-matter-private') return split;
  if (split.privateText === original.trim()) return split;
  return { ...split, privateText: [split.privateText, ...comments.map((c) => c.trim())].filter(Boolean).join('\n\n') };
}

function splitCleanNote(markdown: string, original: string): VaultNoteSplit {
  const lines = markdown.split(LINE_BREAK);
  const fm = frontMatterInfo(lines);
  const whole = (reason: VaultNoteSplit['reason']): VaultNoteSplit => ({
    publicText: '',
    privateText: original.trim(),
    reason,
    privateHasFrontMatter: fm.present && fm.closed,
  });
  if (fm.present && !fm.closed) return whole('unclosed-front-matter');
  if (fm.present && frontMatterMarksPrivate(lines.slice(1, Math.max(fm.end - 1, 1)))) return whole('front-matter-private');
  const cut = cutLine(lines);
  // A cut inside the front matter makes the whole note private.
  if (cut !== -1 && cut < fm.end) return whole('secret-line');
  const bodyEnd = cut === -1 ? lines.length : cut;
  const { kept, moved } = extractMarkedLines(lines.slice(fm.end, bodyEnd));
  const privateRaw = cut === -1 ? '' : lines.slice(cut).join('\n');
  return {
    publicText: stripPrivateSections(kept.join('\n')).markdown.trim(),
    privateText: [moved.join('\n'), privateRaw].map((s) => s.trim()).filter(Boolean).join('\n\n'),
    reason: cut === -1 ? 'none' : 'secret-line',
    privateHasFrontMatter: false,
  };
}

const MIN_TERM_LENGTH = 3;
const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

const EMPHASIS = /[*~=]/gu;
const GAP_CHARS = /[\u115F\u1160\u3164\uFFA0\u2800]/gu;
/** [tag and comment fill, unknown entity fill]; an unknown entity is kept as written when the fill is undefined. */
const FILLS: readonly (readonly [string, string | undefined])[] = [['', undefined], [' ', undefined], ['', ''], ['', ' '], [' ', ''], [' ', ' ']];
const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: ' ', nonbreakingspace: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', numsp: ' ', puncsp: ' ', hairsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  lsquo: "'", rsquo: "'", hyphen: '-', ndash: '-', mdash: '-', shy: '', zwj: '', zwnj: '', zerowidthspace: '',
  mediumspace: ' ', thickspace: ' ', thinspace: ' ', verythinspace: ' ', emsp13: ' ', emsp14: ' ', tab: ' ', newline: ' ',
  nobreak: '', ic: '', it: '', af: '', invisibletimes: '', invisiblecomma: '', applyfunction: '', lrm: '', rlm: '',
  horbar: '-', minus: '-', dash: '-', lowbar: '_',
  negativethinspace: '', negativeverythinspace: '', negativemediumspace: '', negativethickspace: '', negativeverythickspace: '',
};
/** Decoder for one matching copy. A named entity missing from the table stays as written, or becomes `unknown` when that is given. */
const entityDecoder = (unknown: string | undefined) => (whole: string, dec: string | undefined, hex: string | undefined, name: string | undefined): string => {
  if (name !== undefined) return NAMED_ENTITIES[name.toLowerCase()] ?? unknown ?? whole;
  const code = dec !== undefined ? Number(dec) : Number.parseInt(hex ?? '', 16);
  const valid = Number.isInteger(code) && code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
  return valid ? String.fromCodePoint(code) : whole;
};

/**
 * Matching copy only (output always copies the original lines): NFKC, no format character (soft hyphen, zero-width,
 * direction marks, BOM), variation selector, combining grapheme joiner or Mongolian vowel separator, accents dropped
 * (NFD, no combining marks), one apostrophe, and dotted/dotless Turkish i folded to i.
 */
const prep = (text: string): string => text.normalize('NFKC')
  .replace(/[\p{Cf}\u034F\uFE00-\uFE0F\u{E0100}-\u{E01EF}\u180E\u115F\u1160\u3164\uFFA0\u2800\p{Me}]/gu, '')
  .normalize('NFD').replace(/\p{Mn}/gu, '')
  .replace(/[’‘ʼ′]/gu, "'")
  .replace(/[İı]/gu, 'i');
/** The text a Markdown reader sees: HTML tags and comments, entities, backslash escapes, code ticks, wikilink and link brackets and aliases removed or decoded. */
const stripInline = (text: string, tagSeparator = '', unknownEntity?: string): string => prep(text
  .replace(/%%[^\n]*?%%/gu, tagSeparator)
  .replace(/<!--[\s\S]*?-->/gu, tagSeparator)
  .replace(/<\/?[A-Za-z](?:[^<>"']|"[^"]*"|'[^']*')*>/gu, tagSeparator)
  .replace(/<\/?[A-Za-z][^<>]*>/gu, tagSeparator)
  .replace(/&(?:#(\d+)|#[xX]([0-9a-fA-F]+)|([A-Za-z][A-Za-z0-9]*));/gu, entityDecoder(unknownEntity))
  .replace(/\\([!-/:-@[-`{-~])/gu, '$1')
  .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/gu, '$1 $2')
  .replace(/\]\((?:[^()]|\([^()]*\))*\)/gu, '')
  .replace(/\]\[[^\]]*\]/gu, '')
  .replace(/[`[\]]/gu, ''));
/** Words of a term. Normal terms also split on the hyphen family (- and U+2010 to U+2015, and U+2212); exact terms only on whitespace. */
const termWords = (term: string, exact = true): string => prep(term).trim().split(exact ? /\s+/u : /[\s\-‐-―−]+/u).filter(Boolean).join(' ');
const hasWordChar = (text: string): boolean => /[\p{L}\p{N}]/u.test(text);

/**
 * Dedupe terms after normalisation. Normal terms dedupe case-insensitively, exact terms case-sensitively.
 * A term given in both lists stays a normal term (`overlap` counts those).
 */
export function resolveTerms(terms: readonly string[], exactTerms: readonly string[] = []): { terms: string[]; exactTerms: string[]; overlap: number } {
  for (const term of [...terms, ...exactTerms]) {
    // A term with no letter or digit would give a pattern that matches every block. Never echo the term.
    if (!hasWordChar(termWords(term))) throw new Error('An excluded term has no letter or digit once normalised.');
  }
  const normal: string[] = [];
  const seen = new Set<string>();
  for (const term of terms) {
    const key = termWords(term, false).toLowerCase();
    if (!seen.has(key)) { seen.add(key); normal.push(term); }
  }
  const exact: string[] = [];
  const seenExact = new Set<string>();
  let overlap = 0;
  for (const term of exactTerms) {
    const key = termWords(term);
    if (seenExact.has(key)) continue;
    seenExact.add(key);
    if (seen.has(termWords(term, false).toLowerCase())) { overlap += 1; continue; }
    exact.push(term);
  }
  return { terms: normal, exactTerms: exact, overlap };
}

/**
 * Literal match with a word boundary on both ends (letters and digits are word characters). The words of a term
 * may be separated by whitespace (any kind, including a line break), `_` or `%20`; normal terms also accept the hyphen family.
 * Normal terms ignore case; exact terms do not. No plural matching: pass plurals as extra terms.
 */
function termPattern(term: string, exact: boolean): RegExp {
  const words = termWords(term, exact).split(' ').map(escapeRegex);
  const separator = exact ? '(?:\\s|_|%20)+' : '(?:[\\s_\\-\\u2010-\\u2015\\u2212]|%20)+';
  return new RegExp(`(?<![\\p{L}\\p{N}])${words.join(separator)}(?![\\p{L}\\p{N}])`, exact ? 'u' : 'iu');
}

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/u;
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/u;
const LIST_ITEM = /^([ \t]*)(?:[-*+]|\d+[.)])[ \t]+/u;
const THEMATIC = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/u;
const QUOTE_START = /^ {0,3}>/u;
const QUOTE_MARK = /^[ \t]*(?:>[ \t]?)+/u;
const TABLE_ROW = /^[ \t]*\|/u;
const TABLE_DELIMITER = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/u;
const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/u;
const indentOf = (line: string): number => /^[ \t]*/u.exec(line)![0].replaceAll('\t', '    ').length;
const isBlank = (line: string): boolean => line.trim() === '';
const isThematic = (line: string): boolean => THEMATIC.test(line);
const isListItem = (line: string): boolean => !isThematic(line) && LIST_ITEM.test(line);
/** CommonMark: inside a paragraph only a bullet with content or an ordered item numbered 1 starts a list; anything else continues the paragraph. */
const isWeakItem = (line: string): boolean => {
  const m = /^[ \t]*(?:[-*+]|(\d+)[.)])[ \t]*(.*)$/u.exec(line);
  return m !== null && isListItem(line) && (m[2]!.trim() === '' || (m[1] !== undefined && Number(m[1]) !== 1));
};
const isStructural = (line: string): boolean => isListItem(line) || TABLE_ROW.test(line);
/** A line that can sit inside a paragraph run: not a list item, table row or thematic break. */
const isPlain = (line: string): boolean => !isStructural(line) && !isThematic(line);
/** A line that continues a paragraph run: plain, or a weak list item that cannot interrupt one. */
const continuesRun = (line: string): boolean => isPlain(line) || (isWeakItem(line) && !isThematic(line));
const isDelimiterRow = (line: string): boolean => line.includes('|') && TABLE_DELIMITER.test(line);
/** A line that starts another block, so a table stops before it. */
const endsTable = (line: string): boolean => isListItem(line) || isThematic(line) || QUOTE_START.test(line);
const countOf = (line: string, marker: string): number => line.split(marker).length - 1;

/** One block-level piece of the body: a blank line, an opaque block (fence or multi-line comment), a heading or one text line. */
interface Unit { s: number; e: number; kind: 'blank' | 'opaque' | 'heading' | 'text'; level: number; indent: number }

/** The closing line of an opaque block that opens on line `i`, or -1 when line `i` opens none. Unclosed blocks run to the end. */
function opaqueEnd(lines: readonly string[], i: number): number {
  const line = lines[i]!;
  const fence = FENCE_OPEN.exec(line);
  // CommonMark: a backtick fence's info string holds no backtick; a fence is indented 0-3 spaces.
  if (fence !== null && !(fence[1]![0] === '`' && fence[2]!.includes('`'))) {
    const mark = fence[1]!;
    const close = new RegExp(`^ {0,3}${mark[0] === '`' ? '`' : '~'}{${mark.length},}[ \\t]*$`, 'u');
    let k = i + 1;
    while (k < lines.length && !close.test(lines[k]!)) k++;
    return Math.min(k, lines.length - 1);
  }
  for (const [open, shut, odd] of [['%%', '%%', true], ['<!--', '-->', false]] as const) {
    const opens = odd ? countOf(line, open) % 2 === 1 : line.includes(open) && !line.slice(line.lastIndexOf(open)).includes(shut);
    if (!opens) continue;
    let k = i + 1;
    while (k < lines.length && !lines[k]!.includes(shut)) k++;
    return Math.min(k, lines.length - 1);
  }
  return -1;
}

/** Split the lines from `from` on into units. Fences and comments are opaque; setext headings are one heading unit. */
function segment(lines: readonly string[], from: number): Unit[] {
  const units: Unit[] = [];
  const push = (s: number, e: number, kind: Unit['kind'], level = 0): void => { units.push({ s, e, kind, level, indent: indentOf(lines[s]!) }); };
  // True while the previous unit is a line a following plain line would continue, so an underline there is no setext heading.
  let open = false;
  let i = from;
  while (i < lines.length) {
    const line = lines[i]!;
    if (isBlank(line)) { push(i, i + 1, 'blank'); open = false; i++; continue; }
    const end = opaqueEnd(lines, i);
    const atx = HEADING.exec(line);
    if (atx !== null) {
      // A comment that opens on a heading line belongs to that heading.
      const e = end === -1 ? i + 1 : end + 1;
      push(i, e, 'heading', atx[1]!.length);
      open = false;
      i = e;
      continue;
    }
    if (end !== -1) { push(i, end + 1, 'opaque'); open = false; i = end + 1; continue; }
    if (isThematic(line)) { push(i, i + 1, 'text'); open = false; i++; continue; }
    if (isStructural(line) || QUOTE_START.test(line)) { push(i, i + 1, 'text'); open = true; i++; continue; }
    // An indented code block cannot be continued by a paragraph line: it ends at the first line indented under four spaces.
    const code: boolean = indentOf(line) >= 4 && !open;
    const underlineAllowed = !open && !code && !SETEXT_UNDERLINE.test(line);
    let k = i + 1;
    let setext = -1;
    while (k < lines.length) {
      const next = lines[k]!;
      if (code) { if (isBlank(next) || indentOf(next) < 4) break; k++; continue; }
      if (underlineAllowed && SETEXT_UNDERLINE.test(next)) { setext = k; break; }
      if (isBlank(next) || HEADING.test(next) || (isStructural(next) && !isWeakItem(next)) || isThematic(next) || QUOTE_START.test(next) || opaqueEnd(lines, k) !== -1) break;
      k++;
    }
    if (setext !== -1) {
      push(i, setext + 1, 'heading', lines[setext]!.trim().startsWith('=') ? 1 : 2);
      open = false;
      i = setext + 1;
    } else {
      for (let n = i; n < k; n++) push(n, n + 1, 'text');
      open = !code;
      i = k;
    }
  }
  return units;
}

export interface FilterOptions {
  /** True only when the text begins with the note's own closed front matter. Never guessed from the text. */
  frontMatter: boolean;
  /** Case-sensitive terms (no `-` separator). */
  exactTerms?: readonly string[];
}

/**
 * Drop every block that mentions a term. Blocks: a heading (ATX or setext) with its whole section, a list item with
 * its continuation (lazy lines included) and sub-items, a table row (a matching header row drops the whole table),
 * a prose paragraph together with the list items or table rows attached to it, a fenced code block or multi-line
 * comment as one opaque block, and (only when `frontMatter` is true) a front matter key with its indented lines.
 * Subtractive only: the output is always made of lines of the input, so it can never bring back text that
 * the secret split, GM front matter or gm-private stripping already removed.
 */
export function filterExcludedTerms(
  text: string,
  termsIn: readonly string[],
  options: FilterOptions,
): { text: string; dropped: number; perTerm: Record<string, number> } {
  const resolved = resolveTerms(termsIn, options.exactTerms ?? []);
  const patterns = [
    ...resolved.terms.map((term) => [term, termPattern(term, false)] as const),
    ...resolved.exactTerms.map((term) => [term, termPattern(term, true)] as const),
  ];
  const perTerm: Record<string, number> = Object.fromEntries(patterns.map(([term]) => [term, 0]));
  if (patterns.length === 0 || text === '') return { text, dropped: 0, perTerm };
  let dropped = 0;
  // Each block is tested as written and with quote markers removed, each with and without emphasis markers and with
  // inline markup (entities, escapes, code ticks, wikilinks, links, HTML) reduced to the text that renders.
  const variants = (block: readonly string[]): string[] => {
    const raw = block.join('\n');
    const unquoted = block.map((l) => l.replace(QUOTE_MARK, '')).join('\n');
    const copies: string[] = [];
    // A weak list marker inside a paragraph is text, so a term can run through it: also match with those markers removed.
    const unmarked = block.map((l, i) => (i > 0 && isWeakItem(l) ? l.replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]*/u, '') : l)).join('\n');
    const bases = new Set([raw, unquoted, unmarked, unmarked.split('\n').map((l) => l.replace(QUOTE_MARK, '')).join('\n')]);
    // Text inside a comment is still source text: also try each base with the comment marks themselves removed.
    for (const base of [...bases]) bases.add(base.replace(/<!--|-->|%%/gu, ''));
    // Hangul fillers and the braille blank render as a gap, so each base is also tried with them as spaces.
    for (const base of [...bases]) bases.add(base.replace(GAP_CHARS, ' '));
    for (const base of bases) {
      const plain = prep(base);
      copies.push(plain, plain.replace(EMPHASIS, ''));
      // Tags, comments and unknown named entities are each tried removed and as a space.
      for (const [tagFill, unknownFill] of FILLS) {
        const stripped = stripInline(base, tagFill, unknownFill);
        copies.push(stripped, stripped.replace(EMPHASIS, ''));
      }
    }
    return copies;
  };
  const hits = (block: readonly string[]): boolean => {
    const copies = variants(block);
    return patterns.some(([, re]) => copies.some((copy) => re.test(copy)));
  };
  const drop = (block: readonly string[]): void => {
    const copies = variants(block);
    dropped += 1;
    for (const [term, re] of patterns) if (copies.some((copy) => re.test(copy))) perTerm[term] = (perTerm[term] ?? 0) + 1;
  };

  const lines = text.split(LINE_BREAK);
  const out: string[] = [];
  const isCommentUnit = (unit: Unit): boolean => unit.kind === 'opaque' && FENCE_OPEN.exec(lines[unit.s]!) === null;
  const fm = options.frontMatter ? frontMatterInfo(lines) : { present: false, closed: false, end: 0 };
  let bodyStart = 0;
  if (fm.present && fm.closed) {
    const fmEnd = fm.end - 1; // index of the closing fence
    // Group by top-level key: a column-0 line (not a "- " item) plus every following indented, "- " or blank line.
    const groups: string[][] = [];
    for (const line of lines.slice(1, fmEnd)) {
      const continuation = /^[ \t]/u.test(line) || /^-[ \t]/u.test(line) || isBlank(line);
      if (continuation && groups.length > 0) groups[groups.length - 1]!.push(line);
      else groups.push([line]);
    }
    const keep: string[] = [];
    for (const group of groups) {
      if (hits(group)) drop(group); else keep.push(...group);
    }
    const emptied = dropped > 0 && keep.every(isBlank);
    if (!emptied) out.push(lines[0]!, ...keep, lines[fmEnd]!);
    bodyStart = fm.end;
  }

  const units = segment(lines, bodyStart);
  const linesOf = (unit: Unit): string[] => lines.slice(unit.s, unit.e);
  // Comments stay in private text, so a term can run through one. From unit `from`, the contiguous comment blocks and
  // plain lines that follow, up to the next blank line or other block; empty unless at least one is a comment.
  const commentChain = (from: number): Unit[] => {
    const chain: Unit[] = [];
    for (let x = from; x < units.length; x++) {
      const unit = units[x]!;
      if (isCommentUnit(unit) || (unit.kind === 'text' && continuesRun(lines[unit.s]!))) chain.push(unit);
      else break;
    }
    return chain.some(isCommentUnit) ? chain : [];
  };
  // Matching with the comments cut out of the text, so a term split by a comment (or one that joins the lines around it) is seen.
  const hitsThroughComments = (head: readonly string[], chain: readonly Unit[]): boolean => {
    if (chain.length === 0) return false;
    const joined = [...head, ...chain.flatMap(linesOf)].join('\n');
    const cut = (fill: string): string => joined.replace(/%%[\s\S]*?%%/gu, fill).replace(/<!--[\s\S]*?-->/gu, fill);
    return hits([cut('')]) || hits([cut(' ')]);
  };
  let u = 0;
  while (u < units.length) {
    const unit = units[u]!;
    if (unit.kind === 'blank') { out.push(...linesOf(unit)); u++; continue; }
    if (unit.kind === 'opaque') {
      const block = linesOf(unit);
      const chain = isCommentUnit(unit) ? commentChain(u) : [];
      if (chain.length > 0 && !hits(block) && hitsThroughComments([], chain)) {
        const all = chain.flatMap(linesOf);
        drop(all);
        u += chain.length;
        continue;
      }
      if (hits(block)) drop(block); else out.push(...block);
      u++;
      continue;
    }
    if (unit.kind === 'heading') {
      const block = linesOf(unit);
      if (!hits(block)) { out.push(...block); u++; continue; }
      let v = u + 1;
      while (v < units.length && !(units[v]!.kind === 'heading' && units[v]!.level <= unit.level)) block.push(...linesOf(units[v++]!));
      drop(block);
      u = v;
      continue;
    }
    const line = lines[unit.s]!;
    const tableNext = units[u + 1];
    // A matching table header drops the table: GFM rows need no leading pipe, so it runs to the first blank line or other block.
    if (line.includes('|') && tableNext !== undefined && tableNext.kind === 'text' && isDelimiterRow(lines[tableNext.s]!) && hits([line])) {
      const block = [line, lines[tableNext.s]!];
      let v = u + 2;
      while (v < units.length && units[v]!.kind === 'text' && !endsTable(lines[units[v]!.s]!)) block.push(lines[units[v++]!.s]!);
      drop(block);
      u = v;
      continue;
    }
    if (TABLE_ROW.test(line)) {
      if (hits([line])) drop([line]); else out.push(line);
      u++;
      continue;
    }
    if (isListItem(line)) {
      const base = unit.indent;
      const head = [line];
      let v = u + 1;
      // Lazy continuation: any following non-structural text line belongs to the item, whatever its indent.
      while (v < units.length) {
        const next = units[v]!;
        if (next.kind === 'text' && isPlain(lines[next.s]!)) head.push(lines[next.s]!);
        else if (next.kind === 'opaque' && next.indent > base) head.push(...linesOf(next));
        else break;
        v++;
      }
      if (!hits(head)) { out.push(...head); u = v; continue; }
      const block = [...head];
      while (v < units.length) {
        const next = units[v]!;
        if (next.kind === 'blank') {
          let w = v;
          while (w < units.length && units[w]!.kind === 'blank') w++;
          const after = units[w];
          if (after !== undefined && after.kind !== 'heading' && after.indent > base) {
            for (let x = v; x < w; x++) block.push(...linesOf(units[x]!));
            v = w;
            continue;
          }
          break;
        }
        if (next.kind === 'heading') break;
        const lazy = next.kind === 'text' && isPlain(lines[next.s]!);
        if (!lazy && next.indent <= base) break;
        block.push(...linesOf(next));
        v++;
      }
      drop(block);
      u = v;
      continue;
    }
    if (isThematic(line)) { out.push(line); u++; continue; }
    const run = [line];
    let v = u + 1;
    const startsTable = (x: number): boolean => {
      const head = units[x]!;
      const delim = units[x + 1];
      return lines[head.s]!.includes('|') && delim !== undefined && delim.kind === 'text' && isDelimiterRow(lines[delim.s]!);
    };
    while (v < units.length && units[v]!.kind === 'text' && continuesRun(lines[units[v]!.s]!) && !startsTable(v)) run.push(lines[units[v++]!.s]!);
    if (!hits(run) && !hitsThroughComments(run, commentChain(v))) { out.push(...run); u = v; continue; }
    // A matching paragraph also takes the list items or table rows attached to it, up to the next blank line or heading.
    const block = [...run];
    while (v < units.length && units[v]!.kind !== 'blank' && units[v]!.kind !== 'heading' && !isThematic(lines[units[v]!.s]!)) block.push(...linesOf(units[v++]!));
    drop(block);
    u = v;
  }
  if (dropped === 0) return { text, dropped, perTerm };
  // Trim blank lines only: a kept first line such as indented code must stay as it was.
  const joined = out.join('\n').replace(/^(?:[ \t]*\n)+/u, '').replace(/(?:\n[ \t]*)+$/u, '');
  return { text: joined.trim() === '' ? '' : joined, dropped, perTerm };
}


function walk(root: string): string[] {
  const files: string[] = [];
  const visit = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      // Symlinks are neither directories nor files here, so they are never followed.
      if (entry.isDirectory()) visit(full);
      else if (entry.isFile()) files.push(full);
    }
  };
  visit(root);
  return files.sort();
}

/** Read the vault folder and classify every file. Reads only included Markdown notes. */
export function scanVault(folder: string, options: VaultUniverseOptions): VaultScan {
  const root = resolve(folder);
  const scan: VaultScan = { included: [], excluded: [], canonBible: {}, privateCanon: {} };
  const resolved = resolveTerms(options.excludeTerms ?? [], options.excludeTermsExact ?? []);
  const terms = resolved.terms;
  const exactTerms = resolved.exactTerms;
  const active = terms.length + exactTerms.length > 0;
  const filterReport: TermFilterReport = {
    terms: [...terms],
    exactTerms: [...exactTerms],
    overlap: resolved.overlap,
    perTerm: Object.fromEntries([...terms, ...exactTerms].map((t) => [t, 0])),
    perNote: [],
  };
  for (const full of walk(root)) {
    const rel = normPath(relative(root, full));
    if (isExcludedFolder(rel, options.excludes)) { scan.excluded.push({ path: rel, reason: 'folder' }); continue; }
    if (!rel.toLowerCase().endsWith('.md')) { scan.excluded.push({ path: rel, reason: 'non-markdown' }); continue; }
    // Split first, filter after: the term filter only removes lines from what the split already produced.
    const split = splitVaultNote(readFileSync(full, 'utf8'));
    if (active) {
      // Public text never starts with the note's front matter (the split removed it); private text only sometimes does.
      const pub = filterExcludedTerms(split.publicText, terms, { frontMatter: false, exactTerms });
      const priv = filterExcludedTerms(split.privateText, terms, { frontMatter: split.privateHasFrontMatter, exactTerms });
      split.publicText = pub.text;
      split.privateText = priv.text;
      const noteDropped = pub.dropped + priv.dropped;
      if (noteDropped > 0) filterReport.perNote.push({ path: rel, dropped: noteDropped });
      for (const term of [...terms, ...exactTerms]) filterReport.perTerm[term] = (filterReport.perTerm[term] ?? 0) + (pub.perTerm[term] ?? 0) + (priv.perTerm[term] ?? 0);
    }
    scan.included.push({ path: rel, publicChars: split.publicText.length, privateChars: split.privateText.length });
    if (split.publicText) scan.canonBible[rel] = split.publicText;
    if (split.privateText) scan.privateCanon[rel] = split.privateText;
  }
  if (active) scan.termFilter = filterReport;
  return scan;
}

/** Paths and counts only; never any note text. */
export function formatVaultDryRun(scan: VaultScan, name: string): string {
  const out: string[] = [`Universe-only dry run for "${name}". No database or model call is made; note text is never printed.`];
  out.push(`Included files (${scan.included.length}): path | public chars | private chars`);
  for (const file of scan.included) out.push(`  ${file.path} | ${file.publicChars} | ${file.privateChars}`);
  out.push(`Excluded files (${scan.excluded.length}):`);
  for (const file of scan.excluded) out.push(`  ${file.path} (${file.reason})`);
  const pub = scan.included.reduce((sum, file) => sum + file.publicChars, 0);
  const priv = scan.included.reduce((sum, file) => sum + file.privateChars, 0);
  out.push(`Totals: public chars=${pub}; private chars=${priv}; included=${scan.included.length}; excluded=${scan.excluded.length}`);
  if (scan.termFilter !== undefined) {
    out.push('Dropped blocks per excluded term (counts only):');
    for (const term of scan.termFilter.terms) out.push(`  ${term}: ${scan.termFilter.perTerm[term] ?? 0}`);
    for (const term of scan.termFilter.exactTerms) out.push(`  ${term} (exact): ${scan.termFilter.perTerm[term] ?? 0}`);
    if (scan.termFilter.overlap > 0) out.push(`Note: ${scan.termFilter.overlap} term(s) were given as both --exclude-term and --exclude-term-exact; the normal (case-insensitive) one is used.`);
    out.push(`Notes that lost at least one block (${scan.termFilter.perNote.length}): path | dropped blocks`);
    for (const note of scan.termFilter.perNote) out.push(`  ${note.path} | ${note.dropped}`);
  }
  return out.join('\n');
}

const SAFE_ERROR_NAMES = new Set(['UniverseNotFoundError', 'UniverseVersionNotFoundError', 'SpendCapExceededError', 'ProviderRateLimitError']);

/** True for errors whose message is known to hold no note text (ids, caps, our own refusals). */
export function isSafeImportError(error: unknown): error is Error {
  if (!(error instanceof Error)) return false;
  return SAFE_ERROR_NAMES.has(error.name) || SAFE_ERROR_NAMES.has(error.constructor.name) || error.message.startsWith('No public canon found');
}

/** One warning line per canon compression part that came back empty; never note text. */
export function describeCompressionFailures(compression: { summary: boolean; rules: boolean }): string[] {
  const failed = [...(compression.summary ? [] : ['summary']), ...(compression.rules ? [] : ['rules'])];
  return failed.length === 0 ? [] : [`Canon compression failed for: ${failed.join(', ')}. The universe was created without it.`];
}

export interface VaultUniverseArgs {
  ownerId: string;
  folder: string;
  name: string;
  schemaFromUniverse?: string;
  dryRun: boolean;
  allowRemote: boolean;
  modelPreset?: 'local' | 'hosted';
  excludes: string[];
  /** --exclude-term values (literal, case-insensitive, word-bounded). */
  excludeTerms: string[];
  /** --exclude-term-exact values (literal, case-sensitive, word-bounded). */
  excludeTermsExact: string[];
  /** --include values that matched no default exclude (they changed nothing). */
  unmatchedIncludes: string[];
}

const dedupeTerms = (terms: readonly string[], exact: boolean): string[] => {
  const seen = new Set<string>();
  return terms.filter((term) => {
    const key = exact ? termWords(term) : termWords(term, false).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

/** Usage: <owner-id> <vault-folder> --name "<name>" --schema-from-universe <id> (not needed with --dry-run) [--dry-run] [--allow-remote]
 * [--model-preset local|hosted] [--exclude <folder>]... [--include <folder>]... [--exclude-term <text, 3+ chars>]... [--exclude-term-exact <text, 3+ chars>]... */
export function parseVaultUniverseArgs(args: readonly string[]): VaultUniverseArgs {
  const positional: string[] = [];
  const single = new Map<string, string | true>();
  const extraExcludes: string[] = [];
  const includes: string[] = [];
  const excludeTerms: string[] = [];
  const excludeTermsExact: string[] = [];
  const valueFlags = new Set(['--name', '--schema-from-universe', '--model-preset', '--exclude', '--include', '--exclude-term', '--exclude-term-exact']);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    if (!arg.startsWith('--')) { positional.push(arg); continue; }
    if (arg === '--dry-run' || arg === '--allow-remote') {
      if (single.has(arg)) throw new Error(`Duplicate flag: ${arg}`);
      single.set(arg, true);
      continue;
    }
    if (!valueFlags.has(arg)) throw new Error(`Unknown flag: ${arg}`);
    const value = args[++i];
    if (arg === '--exclude-term' || arg === '--exclude-term-exact') {
      if (value === undefined || value.startsWith('--') || termWords(value).length < MIN_TERM_LENGTH) {
        throw new Error(`${arg} needs a term of at least ${MIN_TERM_LENGTH} characters.`);
      }
      if (!hasWordChar(termWords(value))) throw new Error(`${arg} needs a term with at least one letter or digit.`);
      (arg === '--exclude-term' ? excludeTerms : excludeTermsExact).push(value.trim());
      continue;
    }
    if (!value || value.startsWith('--')) throw new Error(`Missing value for ${arg}`);
    if (arg === '--exclude') extraExcludes.push(value);
    else if (arg === '--include') includes.push(value);
    else {
      if (single.has(arg)) throw new Error(`Duplicate flag: ${arg}`);
      single.set(arg, value);
    }
  }
  if (positional.length !== 2) throw new Error('Expected <owner-id> <vault-folder>.');
  const name = single.get('--name');
  if (typeof name !== 'string' || !name.trim()) throw new Error('--name is required.');
  const schemaFrom = single.get('--schema-from-universe');
  if (typeof schemaFrom === 'string' && !UUID.test(schemaFrom)) throw new Error('--schema-from-universe must be a UUID.');
  if (!single.has('--dry-run') && schemaFrom === undefined) {
    throw new Error('--schema-from-universe <uuid> is required for a real run (a new universe must not silently get the NarutoLarp schema).');
  }
  const preset = single.get('--model-preset');
  if (preset !== undefined && preset !== 'local' && preset !== 'hosted') throw new Error('Invalid model preset.');
  const dropped = new Set(includes.map((p) => normPath(p).replace(/\/+$/u, '').toLowerCase()));
  const defaults = new Set(DEFAULT_VAULT_EXCLUDES.map((p) => p.toLowerCase()));
  const unmatchedIncludes = includes.filter((p) => !defaults.has(normPath(p).replace(/\/+$/u, '').toLowerCase()));
  const excludes = [...DEFAULT_VAULT_EXCLUDES.filter((p) => !dropped.has(p.toLowerCase())), ...extraExcludes];
  return {
    ownerId: positional[0]!,
    folder: positional[1]!,
    name: name.trim(),
    ...(typeof schemaFrom === 'string' ? { schemaFromUniverse: schemaFrom } : {}),
    dryRun: single.has('--dry-run'),
    allowRemote: single.has('--allow-remote'),
    ...(preset ? { modelPreset: preset as 'local' | 'hosted' } : {}),
    excludes,
    excludeTerms: dedupeTerms(excludeTerms, false),
    excludeTermsExact: dedupeTerms(excludeTermsExact, true),
    unmatchedIncludes,
  };
}
