import { MODERATION_TERM_PACKS, isPackRating } from '@/lib/moderation/term-packs';

/**
 * Moderation pre-filter (model-call-reduction 3.1). Pure and synchronous:
 * decides only whether the moderator model needs to run. Not wired into the
 * turn flow yet (3.2). Fails closed itself: it never throws, and an unknown rating or invalid input
 * returns a tripped result with a reason.
 *
 * Normalisation: Unicode NFKC, lowercase, zero-width characters removed, then
 * common digit and symbol substitutions mapped back to letters. Matching is
 * whole-word only: a term never matches inside a longer word.
 */

export interface PrefilterSubmission {
  content: string;
}

export interface PrefilterMatch {
  /** Index into the submissions array. */
  index: number;
  /** The normalised term that matched. */
  term: string;
  source: 'pack' | 'story';
}

export interface PrefilterResult {
  tripped: boolean;
  matches: PrefilterMatch[];
  /** Set only when the pre-filter tripped because it could not run safely. */
  reason?: 'unknown_rating' | 'invalid_submission';
}

const SUBSTITUTIONS: Readonly<Record<string, string>> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '8': 'b',
  '@': 'a',
  $: 's',
  '!': 'i',
  '|': 'i',
};

const ZERO_WIDTH = /[​-‍⁠﻿­]/g;

/** Collapse a string to the form terms and submissions are compared in. */
export function normaliseForModeration(text: string): string {
  const folded = text.normalize('NFKC').toLowerCase().replace(ZERO_WIDTH, '');
  let out = '';
  for (const ch of folded) {
    out += SUBSTITUTIONS[ch] ?? ch;
  }
  // Anything that is not a letter or digit separates words; runs collapse.
  return out.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termMatcher(normalisedTerm: string): RegExp {
  const body = normalisedTerm.split(' ').map(escapeRegExp).join(' ');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, 'u');
}

export function prefilterSubmissions(
  submissions: readonly PrefilterSubmission[],
  rating: string,
  storyTerms: readonly unknown[] = [],
): PrefilterResult {
  // Fails closed: anything it cannot evaluate is "tripped" so the moderator runs.
  if (typeof rating !== 'string' || !isPackRating(rating)) {
    return { tripped: true, matches: [], reason: 'unknown_rating' };
  }
  if (submissions.some((submission) => typeof submission?.content !== 'string')) {
    return { tripped: true, matches: [], reason: 'invalid_submission' };
  }

  const seen = new Set<string>();
  const terms: { term: string; source: 'pack' | 'story'; matcher: RegExp }[] = [];
  const add = (raw: string, source: 'pack' | 'story'): void => {
    const term = normaliseForModeration(raw);
    if (term.length === 0 || seen.has(term)) return;
    seen.add(term);
    terms.push({ term, source, matcher: termMatcher(term) });
  };
  for (const raw of MODERATION_TERM_PACKS[rating]) add(raw, 'pack');
  for (const raw of storyTerms) {
    if (typeof raw === 'string') add(raw, 'story');
  }

  const matches: PrefilterMatch[] = [];
  submissions.forEach((submission, index) => {
    const text = normaliseForModeration(submission.content);
    for (const { term, source, matcher } of terms) {
      if (matcher.test(text)) matches.push({ index, term, source });
    }
  });

  return { tripped: matches.length > 0, matches };
}
