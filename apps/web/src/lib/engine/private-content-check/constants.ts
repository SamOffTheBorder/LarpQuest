/**
 * Every tunable of the GM-only content matcher lives here and nowhere else.
 * Slice 5 of the change calibrates these; nothing else in the folder may
 * declare a threshold.
 */
export const MATCHER_VERSION = 1;

export const TIER_WEIGHT = { verbatim: 3, phrase: 2, anchor: 1 } as const;
/** Anchor weight when the name appears in two or more private sources and is long enough. */
export const ANCHOR_REPEAT_WEIGHT = 2;
export const ANCHOR_MIN_LENGTH = 3;
/** A name must appear in at least this many private sources to earn ANCHOR_REPEAT_WEIGHT. */
export const ANCHOR_REPEAT_MIN_SOURCES = 2;
/** Anchor weight is divided by this when the public corpus is small. */
export const ANCHOR_SMALL_CORPUS_WEIGHT_DIVISOR = 2;
export const ANCHOR_REPEAT_MIN_LENGTH = 4;
/** Share of a name's private occurrences that must be capitalised. */
export const ANCHOR_CAPITAL_RATIO = 0.8;
/** Public corpora with fewer content tokens than this halve the anchor weight. */
export const PUBLIC_SMALL_CORPUS_TOKENS = 200;

export const FLAG_THRESHOLD = 2;
export const NGRAM_MIN = 3;
export const NGRAM_MAX = 6;
/** A phrase window needs this many content stems (contractions and function words do not count). */
export const MIN_CONTENT_STEMS = 3;
/** ... and at least this many of them must be absent from public text. */
export const MIN_NONPUBLIC_STEMS = 1;
export const VERBATIM_MIN_CHARS = 24;
export const VERBATIM_MIN_TOKENS = 2;
export const VERBATIM_MIN_CONTENT_TOKENS = 2;

export const MATCHED_TERMS_MAX = 12;
export const MATCHED_TERM_MAX_CHARS = 64;

/** Hard input caps. Hitting one truncates (prefix kept) and reports it; never throws. */
export const MAX_PROSE_CHARS = 200_000;
export const MAX_SOURCES = 500;
export const MAX_PRIVATE_CHARS_TOTAL = 1_000_000;
export const MAX_PUBLIC_CHARS_TOTAL = 1_000_000;
export const MAX_FINDINGS = 100;
/** Per index key, how many prose positions are remembered (bounds repeated-phrase cost). */
export const MAX_POSITIONS_PER_KEY = 8;
/** Raw phrase matches kept per source before the scan stops. */
export const MAX_RAW_PHRASE_MATCHES = 20_000;

/** Raw phrase matches kept across all sources before scanning stops. */
export const MAX_RAW_PHRASE_MATCHES_TOTAL = 200_000;
/** Entity names are public text with their own budget so a full public cap never drops them. */
export const MAX_ENTITY_NAME_CHARS_TOTAL = 200_000;

/** Work budgets for the verbatim tier (one step = one candidate checked or one token compared). */
export const MAX_T1_STEPS_PER_SOURCE = 2_000_000;
export const MAX_T1_STEPS_TOTAL = 20_000_000;
export const MAX_T1_HITS_PER_SOURCE = 2_000;
/** Work budget and interval cap for the public-coverage pass that subtracts public text from verbatim runs. */
export const MAX_PUBLIC_CHECK_STEPS = 20_000_000;
export const MAX_PUBLIC_COVER_INTERVALS = 50_000;

/** Two consecutive words form the unit the verbatim index is keyed on. */
export const BIGRAM_SIZE = 2;
/** Packing base for numeric (word id, word id) and (start, length) keys. Larger than any capped token count. */
export const KEY_PACK_BASE = 2_097_152;

/** Tier precedence when merging hits into one finding (higher wins). */
export const TIER_RANK = { verbatim: 3, phrase: 2, anchor: 1 } as const;

/**
 * Fair-share budgets: every source (or public text) gets at least this many steps even when the
 * shared total is spent, so one repetitive source can never starve the others.
 */
export const T1_MIN_STEPS_PER_SOURCE = 20_000;
export const PUBLIC_MIN_STEPS_PER_TEXT = 20_000;
export const PHRASE_MIN_MATCHES_PER_SOURCE = 200;
/** Candidates that are not a run start are cheap but not free: one step is charged per this many of them. */
export const T1_SKIP_STEP_DIVISOR = 16;

/**
 * The verbatim walk over one source is split into chunks of this many tokens. Each chunk gets an even
 * share of what is left of the source's budget, never below the minimum, so repetitive text early in a
 * note cannot starve the end of the same note. A chunk that overruns is abandoned and reported.
 */
export const T1_CHUNK_TOKENS = 1024;
export const T1_MIN_STEPS_PER_CHUNK = 2_000;
/** Prose positions tried per source bigram; more are dropped and reported ('verbatim-candidates'). */
export const T1_MAX_CANDIDATES_PER_BIGRAM = 256;

/**
 * Common-word filter for the verbatim tier: a verbatim piece whose content words are all among the
 * top COMMON_PUBLIC_WORDS_TOP public stems (each seen at least COMMON_PUBLIC_WORD_MIN_COUNT times)
 * is generic wording, not a quoted secret, and does not flag. Set the top count to 0 to switch it off.
 */
export const COMMON_PUBLIC_WORDS_TOP = 100;
export const COMMON_PUBLIC_WORD_MIN_COUNT = 5;
