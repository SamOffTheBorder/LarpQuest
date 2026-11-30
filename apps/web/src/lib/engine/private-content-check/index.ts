/**
 * GM-only content matcher (slice 1: pure library, nothing calls it yet).
 *
 * Three tiers, no model call, no I/O, no clock, no randomness:
 *   verbatim: a run of consecutive words (>= 24 chars, >= 2 content words) shared with
 *             one GM-only source, minus any part of it that public text also contains;
 *   phrase:   a stemmed 3..6-word window (order-insensitive, >= 3 content stems, at least
 *             one absent from public text) shared with a GM-only source and not in public text;
 *   anchor:   a capitalised name (or its possessive) used capitalised in GM-only text,
 *             absent from public text. Entity names are public, so never anchors.
 * Windows (a sentence plus the next) sum weights; >= FLAG_THRESHOLD flags. An anchor found
 * in several sources is one finding listing every source id.
 *
 * Budgets are shared fairly: each source gets an even share of what is left, never below a
 * minimum, so one repetitive source cannot starve later ones. A run cut short by any budget or
 * cap is never 'clean': it is 'flagged' with incomplete=true, or 'incomplete' (treat like check-failed).
 *
 * Work is bounded by step budgets (constants.ts), not only by input caps: repetitive hostile
 * input truncates and reports a reason. The entry point never throws; any internal failure
 * (including a GM note that cannot be located for masking) returns status 'check-failed'.
 *
 * Complexity: O(P + G + U) hashing and interning for P prose, G private, U public tokens;
 * verbatim run extension is limited by MAX_T1_STEPS_*; phrase keys cost a sort of <= 6 items.
 *
 * Deviation from the spec (also listed in the done note): sentences are split with a regex
 * on . ! ? and blank lines, not a language-aware segmenter; anchors are scored in their own
 * global pass rather than inside each source's windows.
 *
 * ENGLISH ONLY: stopwords and stemming are English (lang/en.ts). Other languages
 * degrade to verbatim and anchor matching with noisier results.
 */
import {
  ANCHOR_CAPITAL_RATIO,
  ANCHOR_MIN_LENGTH,
  ANCHOR_REPEAT_MIN_LENGTH,
  ANCHOR_REPEAT_MIN_SOURCES,
  ANCHOR_REPEAT_WEIGHT,
  ANCHOR_SMALL_CORPUS_WEIGHT_DIVISOR,
  BIGRAM_SIZE,
  COMMON_PUBLIC_WORDS_TOP,
  COMMON_PUBLIC_WORD_MIN_COUNT,
  FLAG_THRESHOLD,
  KEY_PACK_BASE,
  MATCHED_TERMS_MAX,
  MATCHED_TERM_MAX_CHARS,
  MATCHER_VERSION,
  MAX_ENTITY_NAME_CHARS_TOTAL,
  MAX_FINDINGS,
  MAX_POSITIONS_PER_KEY,
  MAX_PRIVATE_CHARS_TOTAL,
  MAX_PROSE_CHARS,
  MAX_PUBLIC_CHARS_TOTAL,
  MAX_PUBLIC_CHECK_STEPS,
  MAX_PUBLIC_COVER_INTERVALS,
  MAX_RAW_PHRASE_MATCHES,
  MAX_RAW_PHRASE_MATCHES_TOTAL,
  MAX_SOURCES,
  MAX_T1_HITS_PER_SOURCE,
  MAX_T1_STEPS_PER_SOURCE,
  MAX_T1_STEPS_TOTAL,
  MIN_CONTENT_STEMS,
  MIN_NONPUBLIC_STEMS,
  NGRAM_MAX,
  NGRAM_MIN,
  PHRASE_MIN_MATCHES_PER_SOURCE,
  PUBLIC_MIN_STEPS_PER_TEXT,
  PUBLIC_SMALL_CORPUS_TOKENS,
  T1_MIN_STEPS_PER_SOURCE,
  T1_CHUNK_TOKENS,
  T1_MAX_CANDIDATES_PER_BIGRAM,
  T1_MIN_STEPS_PER_CHUNK,
  T1_SKIP_STEP_DIVISOR,
  TIER_RANK,
  TIER_WEIGHT,
  VERBATIM_MIN_CHARS,
  VERBATIM_MIN_CONTENT_TOKENS,
  VERBATIM_MIN_TOKENS,
} from './constants';
import { fingerprint } from './hash';
import { getLang } from './lang';
import { GmNoteMaskError, maskGmNotes, prepareText, type Token } from './prepare';

export { MATCHER_VERSION };

export type Tier = 'verbatim' | 'phrase' | 'anchor';

export interface MatcherSource {
  /** Opaque id (never source text). Echoed back in findings. */
  id: string;
  text: string;
}

export interface MatcherInput {
  prose: string;
  gmOnlySources: MatcherSource[];
  publicTexts: string[];
  publicEntityNames: string[];
  lang?: string;
}

/**
 * GM-ONLY. `matchedTerms` and `fingerprint` derive from GM-only text. Must stay
 * server-side and manager-only: never send it to a player client, a player-visible
 * page, a log a player can read, or a model prompt that player input can reach.
 */
export interface GmOnlyFinding {
  tier: Tier;
  /** Every GM-only source that produced this finding, sorted. */
  sourceIds: string[];
  /** Offsets into the ORIGINAL prose passed in. */
  start: number;
  end: number;
  /** The chapter's own prose. */
  passage: string;
  score: number;
  /** GM-ONLY: stems/names taken from private text. At most MATCHED_TERMS_MAX of MATCHED_TERM_MAX_CHARS chars. */
  matchedTerms: string[];
  /** Stable across unrelated prose edits; hashes tier, source ids, all terms and the normalised passage. */
  fingerprint: string;
}

/**
 * GM-ONLY, same rule as GmOnlyFinding.
 *
 * status:
 *   'clean'        every source and tier was fully checked and nothing was found.
 *   'flagged'      at least one finding. If `incomplete` is true the check was also cut short,
 *                  so more findings may exist.
 *   'incomplete'   a work budget or input cap cut the check short and nothing was found in the part
 *                  that was checked. NOT a pass. Callers must treat it like 'check-failed'.
 *   'check-failed' no verdict was reached (see `failure`). NOT a pass.
 * Only 'clean' means "checked, nothing found".
 */
export interface GmOnlyMatcherResult {
  matcherVersion: number;
  status: 'clean' | 'flagged' | 'incomplete' | 'check-failed';
  failure?: 'gm-note-mask' | 'internal-error';
  /** True when any budget or cap fired (same as truncated); a 'flagged' result can carry it too. */
  incomplete: boolean;
  truncated: boolean;
  truncationReasons: string[];
  findings: GmOnlyFinding[];
}

interface Hit {
  tier: Tier;
  weight: number;
  first: number; // token index in prose
  last: number;
  anchorKey?: string;
  ids?: string[];
}

interface Candidate {
  tier: Tier;
  score: number;
  first: number;
  last: number;
  sourceIds: Set<string>;
  intervals: [number, number][];
  anchorKeys: Set<string>;
}

type Range = [number, number];

function capText(text: string, limit: number, reasons: Set<string>, name: string): string {
  if (text.length <= limit) return text;
  reasons.add(name);
  return text.slice(0, limit);
}

/** Content = not a function word and not a bare number. Numbers still match, they just never count toward a minimum. */
function isContent(t: Token): boolean {
  return !t.stop && !t.digit;
}

/** Budget for one of `left` remaining units: an even share of what is left, never below `min`, never above `cap`. */
function fairShare(remaining: number, left: number, min: number, cap: number): number {
  return Math.min(cap, Math.max(min, Math.floor(remaining / left)));
}

function phraseKey(tokens: Token[], i: number, n: number): string | null {
  const stems: string[] = [];
  let content = 0;
  for (let k = 0; k < n; k++) {
    const t = tokens[i + k]!;
    stems.push(t.stem);
    if (isContent(t)) content++;
  }
  if (content < MIN_CONTENT_STEMS) return null;
  return n + ':' + stems.sort().join(' ');
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V, limit = Infinity): void {
  const list = map.get(key);
  if (!list) map.set(key, [value]);
  else if (list.length < limit) list.push(value);
}

function mergeRanges(list: Range[]): Range[] {
  const sorted = [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: Range[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = r[1] > last[1] ? r[1] : last[1];
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** Index of the first merged range whose end >= x (ranges sorted, disjoint). */
function firstEndingAtOrAfter(merged: Range[], x: number): number {
  let lo = 0;
  let hi = merged.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (merged[mid]![1] >= x) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}

function containedIn(merged: Range[], a: number, b: number): boolean {
  const at = firstEndingAtOrAfter(merged, a);
  const r = merged[at];
  return r !== undefined && r[0] <= a && r[1] >= b;
}

/** The parts of [a, b] not covered by the merged ranges. */
function subtractRanges(a: number, b: number, cover: Range[]): Range[] {
  const out: Range[] = [];
  let cursor = a;
  for (let idx = firstEndingAtOrAfter(cover, a); idx < cover.length && cover[idx]![0] <= b; idx++) {
    const [x, y] = cover[idx]!;
    if (x > cursor) out.push([cursor, x - 1]);
    if (y + 1 > cursor) cursor = y + 1;
  }
  if (cursor <= b) out.push([cursor, b]);
  return out;
}

/**
 * Maximal runs of equal word ids shared by prose (indexed by bigram) and `s`.
 * `emit` returns false to stop. Work is counted in steps and stops at the budget.
 */
function sharedRuns(
  pIds: Int32Array,
  bigrams: Map<number, number[]>,
  s: Int32Array,
  budget: number,
  emit: (i: number, k: number) => boolean,
): { steps: number; stopped: 'none' | 'steps' | 'emit'; capped: boolean } {
  let steps = 0;
  let skips = 0;
  let cut = false;
  let capped = false;
  const chunks = Math.ceil(s.length / T1_CHUNK_TOKENS);
  let chunkLimit = 0;
  for (let j = 0; j + 1 < s.length; j++) {
    if (j % T1_CHUNK_TOKENS === 0) {
      const left = chunks - Math.floor(j / T1_CHUNK_TOKENS);
      chunkLimit = steps + Math.max(T1_MIN_STEPS_PER_CHUNK, Math.floor((budget - steps) / left));
    }
    const a = s[j]!;
    const b = s[j + 1]!;
    if (a < 0 || b < 0) continue;
    const cands = bigrams.get(a * KEY_PACK_BASE + b);
    if (!cands) continue;
    let tried = 0;
    let overrun = false;
    for (const i of cands) {
      if (++tried > T1_MAX_CANDIDATES_PER_BIGRAM) {
        capped = true;
        break;
      }
      if (j > 0 && i > 0 && s[j - 1] === pIds[i - 1]) {
        // Not a run start: nearly free, so charged at one step per T1_SKIP_STEP_DIVISOR skips.
        skips++;
        if (skips % T1_SKIP_STEP_DIVISOR === 0) {
          steps++;
          if (steps > chunkLimit) overrun = true;
        }
      } else {
        steps++;
        if (steps > chunkLimit) overrun = true;
        else {
          let k = BIGRAM_SIZE;
          while (i + k < pIds.length && j + k < s.length && pIds[i + k] === s[j + k]) k++;
          steps += k;
          if (!emit(i, k)) return { steps, stopped: 'emit', capped };
          if (steps > chunkLimit) overrun = true;
        }
      }
      if (overrun) break;
    }
    if (overrun) {
      // Abandon the rest of this chunk and carry on with the next one.
      cut = true;
      j = (Math.floor(j / T1_CHUNK_TOKENS) + 1) * T1_CHUNK_TOKENS - 1;
    }
  }
  return { steps, stopped: cut ? 'steps' : 'none', capped };
}

/** Sentence-window scoring and grouping of one hit list. */
function groupHits(P: Token[], hits: Hit[]): { score: number; hits: Hit[] }[] {
  const bySentence = new Map<number, Hit[]>();
  for (const h of hits) push(bySentence, P[h.first]!.sentence, h);
  const starts = new Set<number>();
  for (const s of bySentence.keys()) {
    starts.add(s);
    if (s > 0) starts.add(s - 1);
  }
  const flagged: { w: number; score: number; hits: Hit[] }[] = [];
  for (const w of [...starts].sort((a, b) => a - b)) {
    const inWindow = [...(bySentence.get(w) ?? []), ...(bySentence.get(w + 1) ?? [])];
    if (inWindow.length === 0) continue;
    let score = 0;
    const anchorBest = new Map<string, number>();
    for (const h of inWindow) {
      if (h.anchorKey) anchorBest.set(h.anchorKey, Math.max(anchorBest.get(h.anchorKey) ?? 0, h.weight));
      else score += h.weight;
    }
    for (const v of anchorBest.values()) score += v;
    if (score >= FLAG_THRESHOLD) flagged.push({ w, score, hits: inWindow });
  }
  const groups: { score: number; hits: Hit[] }[] = [];
  let group: { end: number; score: number; hits: Set<Hit> } | null = null;
  const emit = (): void => {
    if (group) groups.push({ score: group.score, hits: [...group.hits] });
  };
  for (const f of flagged) {
    if (group && f.w <= group.end) {
      group.end = f.w + 1;
      group.score = Math.max(group.score, f.score);
      for (const h of f.hits) group.hits.add(h);
    } else {
      emit();
      group = { end: f.w + 1, score: f.score, hits: new Set(f.hits) };
    }
  }
  emit();
  return groups;
}

function failed(reason: 'gm-note-mask' | 'internal-error'): GmOnlyMatcherResult {
  return {
    matcherVersion: MATCHER_VERSION,
    status: 'check-failed',
    failure: reason,
    incomplete: false,
    truncated: false,
    truncationReasons: [],
    findings: [],
  };
}

/** Never throws. A failure returns status 'check-failed' with no findings. */
export function matchPrivateContent(input: MatcherInput): GmOnlyMatcherResult {
  try {
    return run(input);
  } catch (e) {
    return failed(e instanceof GmNoteMaskError ? 'gm-note-mask' : 'internal-error');
  }
}

function run(input: MatcherInput): GmOnlyMatcherResult {
  const reasons = new Set<string>();
  const lang = getLang(input.lang);

  // Prose: mask GM notes (offsets preserved; throws GmNoteMaskError if a note cannot be found), then cap.
  const prose = capText(maskGmNotes(input.prose), MAX_PROSE_CHARS, reasons, 'prose');
  const P = prepareText(prose, lang).tokens;

  // Public corpus. Entity names go first under their own budget so no public cap can drop them.
  const publicWords = new Set<string>();
  const publicStems = new Set<string>();
  let publicContent = 0;
  const publicStemCount = new Map<string, number>();
  const publicLists: Token[][] = [];
  const absorb = (toks: Token[]): void => {
    publicLists.push(toks);
    for (const t of toks) {
      publicWords.add(t.lower);
      publicWords.add(t.base);
      publicStems.add(t.stem);
      if (isContent(t)) {
        publicContent++;
        publicStemCount.set(t.stem, (publicStemCount.get(t.stem) ?? 0) + 1);
      }
    }
  };
  let entityBudget = MAX_ENTITY_NAME_CHARS_TOTAL;
  for (const name of input.publicEntityNames) {
    if (entityBudget <= 0) {
      reasons.add('entities');
      break;
    }
    const text = capText(name, entityBudget, reasons, 'entities');
    entityBudget -= text.length;
    absorb(prepareText(text, lang).tokens);
  }
  let publicBudget = MAX_PUBLIC_CHARS_TOTAL;
  for (const rawText of input.publicTexts) {
    if (publicBudget <= 0) {
      reasons.add('public');
      break;
    }
    const text = capText(rawText, publicBudget, reasons, 'public');
    publicBudget -= text.length;
    absorb(prepareText(text, lang).tokens);
  }

  // Private sources.
  let sources = input.gmOnlySources;
  if (sources.length > MAX_SOURCES) {
    reasons.add('sources');
    sources = sources.slice(0, MAX_SOURCES);
  }
  let privateBudget = MAX_PRIVATE_CHARS_TOTAL;
  const prepared: { id: string; tokens: Token[] }[] = [];
  for (const s of sources) {
    if (privateBudget <= 0) {
      reasons.add('private');
      break;
    }
    const text = capText(s.text, privateBudget, reasons, 'private');
    privateBudget -= text.length;
    prepared.push({ id: s.id, tokens: prepareText(text, lang).tokens });
  }

  const candidates: Candidate[] = [];

  if (P.length > 0 && prepared.length > 0) {
    // Prose word ids, bigram index, prefix sums for O(1) run qualification.
    const wordIds = new Map<string, number>();
    const pIds = new Int32Array(P.length);
    P.forEach((t, i) => {
      let id = wordIds.get(t.lower);
      if (id === undefined) {
        id = wordIds.size;
        wordIds.set(t.lower, id);
      }
      pIds[i] = id;
    });
    const idsOf = (toks: Token[]): Int32Array => Int32Array.from(toks, (t) => wordIds.get(t.lower) ?? -1);
    const bigrams = new Map<number, number[]>();
    for (let i = 0; i + 1 < P.length; i++) push(bigrams, pIds[i]! * KEY_PACK_BASE + pIds[i + 1]!, i);
    const charPre = new Int32Array(P.length + 1);
    const contentPre = new Int32Array(P.length + 1);
    const uncommonPre = new Int32Array(P.length + 1);
    const commonStems = new Set(
      [...publicStemCount]
        .filter(([, n]) => n >= COMMON_PUBLIC_WORD_MIN_COUNT)
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
        .slice(0, COMMON_PUBLIC_WORDS_TOP)
        .map(([stem]) => stem),
    );
    P.forEach((t, i) => {
      charPre[i + 1] = charPre[i]! + t.lower.length;
      contentPre[i + 1] = contentPre[i]! + (isContent(t) ? 1 : 0);
      uncommonPre[i + 1] = uncommonPre[i]! + (isContent(t) && !commonStems.has(t.stem) ? 1 : 0);
    });
    const qualifies = (a: number, b: number): boolean => {
      const n = b - a + 1;
      return (
        n >= VERBATIM_MIN_TOKENS &&
        charPre[b + 1]! - charPre[a]! + (n - 1) >= VERBATIM_MIN_CHARS &&
        contentPre[b + 1]! - contentPre[a]! >= VERBATIM_MIN_CONTENT_TOKENS
      );
    };

    /** A verbatim piece made only of very common public words is generic wording, not a quoted secret. */
    const notGeneric = (a: number, b: number): boolean => uncommonPre[b + 1]! - uncommonPre[a]! >= 1;

    const hitsBySource = new Map<string, Hit[]>();
    const addHit = (id: string, h: Hit): void => {
      const l = hitsBySource.get(id);
      if (l) l.push(h);
      else hitsBySource.set(id, [h]);
    };

    // ---- T1 verbatim: maximal shared word runs, budgeted.
    const rawRuns = new Map<string, Range[]>();
    let totalSteps = 0;
    for (let si = 0; si < prepared.length; si++) {
      const src = prepared[si]!;
      const seen = new Set<number>();
      const list: Range[] = [];
      const r = sharedRuns(
        pIds,
        bigrams,
        idsOf(src.tokens),
        fairShare(MAX_T1_STEPS_TOTAL - totalSteps, prepared.length - si, T1_MIN_STEPS_PER_SOURCE, MAX_T1_STEPS_PER_SOURCE),
        (i, k) => {
          const key = i * KEY_PACK_BASE + k;
          if (seen.has(key)) return true;
          seen.add(key);
          if (qualifies(i, i + k - 1)) list.push([i, i + k - 1]);
          return list.length < MAX_T1_HITS_PER_SOURCE;
        },
      );
      totalSteps += r.steps;
      if (r.capped) reasons.add('verbatim-candidates');
      if (r.stopped === 'steps') reasons.add('verbatim-steps');
      if (r.stopped === 'emit') reasons.add('verbatim-hits');
      if (list.length > 0) rawRuns.set(src.id, list);
    }

    // Public coverage: qualifying runs the public text also contains (only when needed).
    let cover: Range[] = [];
    if (rawRuns.size > 0) {
      const coverRaw: Range[] = [];
      let pubSteps = 0;
      for (let pi = 0; pi < publicLists.length; pi++) {
        const toks = publicLists[pi]!;
        const share = fairShare(
          MAX_PUBLIC_CHECK_STEPS - pubSteps,
          publicLists.length - pi,
          PUBLIC_MIN_STEPS_PER_TEXT,
          MAX_PUBLIC_CHECK_STEPS,
        );
        const seen = new Set<number>();
        const r = sharedRuns(pIds, bigrams, idsOf(toks), share, (i, k) => {
          const key = i * KEY_PACK_BASE + k;
          if (seen.has(key)) return true;
          seen.add(key);
          if (qualifies(i, i + k - 1)) coverRaw.push([i, i + k - 1]);
          return coverRaw.length < MAX_PUBLIC_COVER_INTERVALS;
        });
        pubSteps += r.steps;
        if (r.capped) reasons.add('public-candidates');
        if (r.stopped === 'steps') reasons.add('public-steps');
        if (r.stopped === 'emit') reasons.add('public-cover');
      }
      cover = mergeRanges(coverRaw);
    }
    const t1Merged = new Map<string, Range[]>();
    for (const [id, runs] of rawRuns) {
      const seenPiece = new Set<number>();
      const own: Range[] = [];
      for (const [a, b] of runs) {
        for (const [x, y] of subtractRanges(a, b, cover)) {
          const key = x * KEY_PACK_BASE + y;
          if (seenPiece.has(key) || !qualifies(x, y) || !notGeneric(x, y)) continue;
          seenPiece.add(key);
          own.push([x, y]);
          addHit(id, { tier: 'verbatim', weight: TIER_WEIGHT.verbatim, first: x, last: y });
        }
      }
      t1Merged.set(id, mergeRanges(own));
    }

    // ---- T2 phrase: order-insensitive stemmed n-grams.
    const proseKeys = new Map<string, number[]>();
    for (let n = NGRAM_MIN; n <= NGRAM_MAX; n++) {
      for (let i = 0; i + n <= P.length; i++) {
        const key = phraseKey(P, i, n);
        if (key) push(proseKeys, key, i, MAX_POSITIONS_PER_KEY);
      }
    }
    const raw = new Map<string, { key: string; i: number; n: number }[]>();
    const candidateKeys = new Set<string>();
    let rawTotal = 0;
    for (let si = 0; si < prepared.length; si++) {
      const src = prepared[si]!;
      const cap = fairShare(
        MAX_RAW_PHRASE_MATCHES_TOTAL - rawTotal,
        prepared.length - si,
        PHRASE_MIN_MATCHES_PER_SOURCE,
        MAX_RAW_PHRASE_MATCHES,
      );
      const S = src.tokens;
      const list: { key: string; i: number; n: number }[] = [];
      // The cap counts distinct matching keys, not positions: a key repeated in the note or the prose costs once.
      const keysDone = new Set<string>();
      outer: for (let n = NGRAM_MIN; n <= NGRAM_MAX; n++) {
        for (let j = 0; j + n <= S.length; j++) {
          const key = phraseKey(S, j, n);
          const at = key ? proseKeys.get(key) : undefined;
          if (!key || !at || keysDone.has(key)) continue;
          if (keysDone.size >= cap) {
            reasons.add('phrase-matches');
            break outer;
          }
          keysDone.add(key);
          candidateKeys.add(key);
          for (const i of at) list.push({ key, i, n });
        }
      }
      rawTotal += keysDone.size;
      if (list.length > 0) raw.set(src.id, list);
    }
    const publicKeys = new Set<string>();
    if (candidateKeys.size > 0) {
      for (const toks of publicLists) {
        for (let n = NGRAM_MIN; n <= NGRAM_MAX; n++) {
          for (let i = 0; i + n <= toks.length; i++) {
            const key = phraseKey(toks, i, n);
            if (key && candidateKeys.has(key)) publicKeys.add(key);
          }
        }
      }
    }
    const nonPublicStems = (i: number, n: number): number => {
      let count = 0;
      for (let k = i; k < i + n; k++) if (isContent(P[k]!) && !publicStems.has(P[k]!.stem)) count++;
      return count;
    };
    for (const [id, list] of raw) {
      const ranges = list
        .filter((m) => !publicKeys.has(m.key) && nonPublicStems(m.i, m.n) >= MIN_NONPUBLIC_STEMS)
        .map((m) => [m.i, m.i + m.n - 1] as Range)
        .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const own = t1Merged.get(id) ?? [];
      let cur: Range | null = null;
      const flush = (): void => {
        if (!cur) return;
        const [a, b] = cur;
        if (containedIn(own, a, b)) return;
        addHit(id, { tier: 'phrase', weight: TIER_WEIGHT.phrase, first: a, last: b });
      };
      for (const r of ranges) {
        if (cur && r[0] <= cur[1]) cur[1] = Math.max(cur[1], r[1]);
        else {
          flush();
          cur = [r[0], r[1]];
        }
      }
      flush();
    }

    // ---- Per-source windows (verbatim and phrase hits).
    for (const [id, hits] of hitsBySource) {
      for (const g of groupHits(P, hits)) {
        let first = g.hits[0]!.first;
        let last = g.hits[0]!.last;
        let tier: Tier = g.hits[0]!.tier;
        const intervals: Range[] = [];
        for (const h of g.hits) {
          if (h.first < first) first = h.first;
          if (h.last > last) last = h.last;
          if (TIER_RANK[h.tier] > TIER_RANK[tier]) tier = h.tier;
          intervals.push([h.first, h.last]);
        }
        candidates.push({ tier, score: g.score, first, last, sourceIds: new Set([id]), intervals, anchorKeys: new Set() });
      }
    }

    // ---- T3 anchors: one global pass; an anchor in N sources is one hit listing N ids.
    const stats = new Map<string, { occ: number; cap: number; mid: number; ids: Set<string> }>();
    for (const src of prepared) {
      for (const t of src.tokens) {
        if (t.stop || t.base.length < ANCHOR_MIN_LENGTH) continue;
        let s = stats.get(t.base);
        if (!s) stats.set(t.base, (s = { occ: 0, cap: 0, mid: 0, ids: new Set() }));
        s.occ++;
        s.ids.add(src.id);
        if (t.cap) {
          s.cap++;
          if (!t.sentenceStart) s.mid++;
        }
      }
    }
    const small = publicContent < PUBLIC_SMALL_CORPUS_TOKENS;
    const anchors = new Map<string, { weight: number; ids: string[] }>();
    for (const [base, s] of stats) {
      if (s.cap / s.occ < ANCHOR_CAPITAL_RATIO || s.mid < 1) continue;
      if (publicWords.has(base) || publicStems.has(lang.stem(base))) continue;
      let weight =
        s.ids.size >= ANCHOR_REPEAT_MIN_SOURCES && base.length >= ANCHOR_REPEAT_MIN_LENGTH
          ? ANCHOR_REPEAT_WEIGHT
          : TIER_WEIGHT.anchor;
      if (small) weight /= ANCHOR_SMALL_CORPUS_WEIGHT_DIVISOR;
      anchors.set(base, { weight, ids: [...s.ids].sort() });
    }
    const anchorHits: Hit[] = [];
    P.forEach((t, idx) => {
      const a = t.cap ? anchors.get(t.base) : undefined;
      if (!a) return;
      const ids = a.ids.filter((id) => {
        const own = t1Merged.get(id);
        const phraseOwn = hitsBySource.get(id);
        if (own && containedIn(own, idx, idx)) return false;
        return !(phraseOwn && phraseOwn.some((h) => h.tier === 'phrase' && idx >= h.first && idx <= h.last));
      });
      if (ids.length > 0) {
        anchorHits.push({ tier: 'anchor', weight: a.weight, first: idx, last: idx, anchorKey: t.base, ids });
      }
    });
    for (const g of groupHits(P, anchorHits)) {
      let first = g.hits[0]!.first;
      let last = g.hits[0]!.last;
      const sourceIds = new Set<string>();
      const anchorKeys = new Set<string>();
      for (const h of g.hits) {
        if (h.first < first) first = h.first;
        if (h.last > last) last = h.last;
        for (const id of h.ids ?? []) sourceIds.add(id);
        anchorKeys.add(h.anchorKey!);
      }
      candidates.push({ tier: 'anchor', score: g.score, first, last, sourceIds, intervals: [], anchorKeys });
    }
  }

  // ---- Merge identical findings (same span, tier and score) across sources, sort, truncate, finalise.
  const merged = new Map<string, Candidate>();
  for (const c of candidates) {
    const key = `${P[c.first]!.start}|${P[c.last]!.end}|${c.tier}|${c.score}`;
    const prev = merged.get(key);
    if (!prev) merged.set(key, c);
    else {
      for (const id of c.sourceIds) prev.sourceIds.add(id);
      for (const k of c.anchorKeys) prev.anchorKeys.add(k);
      for (const r of c.intervals) prev.intervals.push(r);
    }
  }
  const sorted = [...merged.values()].map((c) => ({ c, ids: [...c.sourceIds].sort() }));
  sorted.sort((x, y) => {
    const a = P[x.c.first]!.start - P[y.c.first]!.start || P[x.c.last]!.end - P[y.c.last]!.end;
    if (a !== 0) return a;
    const xi = x.ids.join('\u0001');
    const yi = y.ids.join('\u0001');
    return xi < yi ? -1 : xi > yi ? 1 : 0;
  });
  if (sorted.length > MAX_FINDINGS) {
    reasons.add('findings');
    sorted.length = MAX_FINDINGS;
  }
  const findings: GmOnlyFinding[] = sorted.map(({ c, ids }) => {
    const start = P[c.first]!.start;
    const end = P[c.last]!.end;
    const terms = new Set<string>(c.anchorKeys);
    for (const [a, b] of mergeRanges(c.intervals)) {
      for (let k = a; k <= b; k++) if (!P[k]!.stop) terms.add(P[k]!.stem);
    }
    const all = [...terms].sort();
    const passage = prose.slice(start, end);
    return {
      tier: c.tier,
      sourceIds: ids,
      start,
      end,
      passage,
      score: c.score,
      matchedTerms: all.slice(0, MATCHED_TERMS_MAX).map((t) => t.slice(0, MATCHED_TERM_MAX_CHARS)),
      fingerprint: fingerprint([c.tier, ids, all, passage.toLowerCase().replace(/\s+/g, ' ').trim()]),
    };
  });

  const incomplete = reasons.size > 0;
  return {
    matcherVersion: MATCHER_VERSION,
    status: findings.length > 0 ? 'flagged' : incomplete ? 'incomplete' : 'clean',
    incomplete,
    truncated: incomplete,
    truncationReasons: [...reasons].sort(),
    findings,
  };
}
