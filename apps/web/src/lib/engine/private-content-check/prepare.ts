import { extractGmNotes } from '../../markdown/gm-notes';
import type { LangData } from './lang';

export interface Token {
  lower: string;
  /** `lower` with a trailing possessive "'s" removed (anchor lookups use this). */
  base: string;
  stem: string;
  stop: boolean;
  /** The whole token is digits ("4", "1203"). A token for matching, but not content for any minimum. */
  digit: boolean;
  /** First letter is upper case in the source text. */
  cap: boolean;
  sentence: number;
  sentenceStart: boolean;
  /** Offsets into the ORIGINAL text handed to prepareText. */
  start: number;
  end: number;
}

export interface Prepared {
  tokens: Token[];
  sentenceCount: number;
}

/**
 * Replace each GM-note paragraph with spaces (newlines kept) so character
 * offsets stay valid. `stripGmNotes` itself cannot be used for this: it
 * deletes and re-joins paragraphs, which shifts every later offset. The
 * recognizer is the same one (`extractGmNotes` in the same module).
 */
/** Raised when a recognised GM note cannot be located in the prose. Callers must fail closed. */
export class GmNoteMaskError extends Error {
  constructor() {
    super('GM note could not be located for masking');
    this.name = 'GmNoteMaskError';
  }
}

export function maskGmNotes(prose: string): string {
  const { notes } = extractGmNotes(prose);
  let out = prose;
  let cursor = 0;
  for (const note of notes) {
    let at = out.indexOf(note.text, cursor);
    let text = note.text;
    if (at < 0) {
      text = note.text.replace(/\n/g, '\r\n');
      at = out.indexOf(text, cursor);
    }
    if (at < 0) throw new GmNoteMaskError();
    out = out.slice(0, at) + text.replace(/[^\r\n]/g, ' ') + out.slice(at + text.length);
    cursor = at + text.length;
  }
  return out;
}

const INVISIBLE = /[­​-‍⁠﻿]/;
const TOKEN = /[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}']*/gu;
const HYPHEN_BREAK = /^-[ \t]*\r?\n[ \t]*$/;
const SENTENCE_BREAK = /[.!?…]|\n[ \t\r]*\n/;

/** NFKC per code point with curly quotes folded, keeping a map back to original offsets. */
function normalizeWithMap(raw: string): { norm: string; from: number[]; to: number[] } {
  const chars: string[] = [];
  const from: number[] = [];
  const to: number[] = [];
  let i = 0;
  for (const cp of raw) {
    const len = cp.length;
    if (!INVISIBLE.test(cp)) {
      let n = cp.normalize('NFKC');
      n = n.replace(/[‘’‚‛ʼ]/g, "'").replace(/[“”„]/g, '"');
      for (const c of n) {
        for (let k = 0; k < c.length; k++) {
          chars.push(c[k]!);
          from.push(i);
          to.push(i + len);
        }
      }
    }
    i += len;
  }
  return { norm: chars.join(''), from, to };
}

/**
 * Tokenise text. Words are runs of letters/digits/apostrophes (digit runs are tokens, so secret numbers and dates can match), so a hyphen
 * splits ("harbor-master" is two tokens) except a hyphen at a line break,
 * which joins ("har-\nbor" is one). English assumptions: whitespace-delimited
 * words; scripts without spaces (CJK, Thai) come out as very long tokens and
 * only the verbatim tier can fire on them.
 */
export function prepareText(raw: string, lang: LangData): Prepared {
  const { norm, from, to } = normalizeWithMap(raw);
  type Raw = { s: number; e: number; text: string };
  const found: Raw[] = [];
  for (const m of norm.matchAll(TOKEN)) {
    found.push({ s: m.index!, e: m.index! + m[0].length, text: m[0] });
  }
  const merged: Raw[] = [];
  for (const t of found) {
    const prev = merged[merged.length - 1];
    if (prev && HYPHEN_BREAK.test(norm.slice(prev.e, t.s))) {
      prev.e = t.e;
      prev.text += t.text;
    } else merged.push({ ...t });
  }

  const tokens: Token[] = [];
  let sentence = 0;
  merged.forEach((t, idx) => {
    const gap = idx === 0 ? '' : norm.slice(merged[idx - 1]!.e, t.s);
    let sentenceStart = idx === 0;
    if (idx > 0 && SENTENCE_BREAK.test(gap)) {
      sentence++;
      sentenceStart = true;
    }
    const text = t.text.replace(/'+$/, '');
    const lower = text.toLowerCase();
    const base = lower.replace(/'s$/, '');
    tokens.push({
      lower,
      base,
      stem: lang.stem(lower),
      stop: lang.stopwords.has(lower) || lang.stopwords.has(base),
      digit: /^\p{N}+$/u.test(base),
      cap: /^\p{Lu}/u.test(text),
      sentence,
      sentenceStart,
      start: from[t.s]!,
      end: to[t.e - 1]!,
    });
  });
  return { tokens, sentenceCount: tokens.length === 0 ? 0 : sentence + 1 };
}
