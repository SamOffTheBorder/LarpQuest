# Done: GM-only content matcher, round 2 (review fixes)

Author: Builder (Claude Sonnet). Change: `gm-only-content-flag`, slice 1. Dir: `apps/web/src/lib/engine/private-content-check/`.
Review addressed: `handoffs/2026-11-24-done-gm-content-matcher-review.md` (REQUEST CHANGES). Spec not edited.

## Checks (from apps/web)

- `npx vitest run` (whole suite): Test Files 219 passed (219); Tests 2880 passed, 1 skipped (2881). Matcher dir: 3 files, 31 tests, all pass.
- `npm run typecheck`: no errors in `private-content-check/`. It still reports 6 errors, all in untracked files that are not mine: `scripts/measure-code-checks.ts` (lines 105, 108, 112) and `scripts/measure-code-checks.test.ts` (line 43). Reported as failing, not fixed (out of scope).

## Timings (reviewer's `perf.ts`, repetitive 'the man and the man and the man and ', no public text)

| prose x private | time | result |
|---|---|---|
| 50,000 x 1,000,000 | 338 ms | no throw, 1 finding, reason `verbatim-steps` |
| 200,000 x 1,000,000 | 323 ms | no throw, 1 finding, reason `verbatim-steps` |
| 200,000 x 20,000 | 84 ms | no throw |
| realistic repeated paragraph x1000 | 135 ms | reasons `phrase-matches,verbatim-steps` |

Repo perf test (`perf.test.ts`) uses the same two sizes plus a 100k public text: about 325 ms each, budget asserted 20 s. Reviewer's `adv.ts` PERF cases: 426 to 638 ms.

## Root cause per fix

- F1: run extension started from every bigram candidate with no pruning (quadratic), each hit carried a full term list, and `Math.min(...)`/`flatMap` spreads overflowed the stack. Now: run-start guard skips non-starts; every candidate and extension step is charged to a budget (`MAX_T1_STEPS_PER_SOURCE`, `_TOTAL`, `MAX_T1_HITS_PER_SOURCE`, `MAX_PUBLIC_CHECK_STEPS`); hits carry only offsets; terms are built once at finalisation; no spreads over large arrays. `matchPrivateContent` wraps `run` in try/catch and returns `status: 'check-failed'`, `failure: 'internal-error'`.
- F2: entity names were appended after public texts and cut by the public cap. Now processed first under `MAX_ENTITY_NAME_CHARS_TOTAL`.
- F3: anchor hits were emitted per source id. Anchors now run in one global pass; one finding lists all `sourceIds`. Identical spans across sources also merge.
- F4: anchor lookup used `lower` (includes "'s"). Tokens now carry `base`; lookup and public checks use it (curly apostrophe is folded earlier).
- F5: contractions were not stop words and tier 2 needed only 2 content stems. Contractions added to `lang/en.ts`; `MIN_CONTENT_STEMS` 3 and at least `MIN_NONPUBLIC_STEMS` (1) stem absent from public text.
- F6: only the maximal run was compared with public text. Now qualifying public runs are subtracted from each private run and each remaining piece must itself qualify.
- F7: the bigram index kept 8 positions per key. Tier 1 index now keeps all positions (budgeted); only tier 2 keys keep `MAX_POSITIONS_PER_KEY`.
- F8: terms were cut to 12 before hashing. Fingerprint = hash of `[tier, sourceIds, ALL terms, normalised passage]` (`hash.ts`).
- F9 (reversible): digit runs are tokens (`\p{N}` in the token regex). Fixtures: no new false positives in the repo suite. On `adv.ts`: 7a (number secret) now flags as phrase; 7b (digits differ) still flags as verbatim, but only because the rest of the sentence is a long shared run, not because of the digits. The digit-only test (`The vault code is 9921 and opens at 1145.`) yields no verbatim finding. No tuning done.
- F10/F12: all thresholds in `constants.ts` (new: batch listed in the table below). Guard test now strips comments and strings and fails on any numeric literal other than 0 and 1 in `index.ts` and `prepare.ts`; the guard's own helper is self-tested. `TIER_RANK` moved to constants.
- F11: stemmer assertion is now `expect(s('burying')).toBe('bury')`.
- F13: `maskGmNotes` throws `GmNoteMaskError`; entry returns `check-failed` with `failure: 'gm-note-mask'` (test in `mask-failure.test.ts`, mocking `extractGmNotes`).
- F14: types renamed `GmOnlyFinding` / `GmOnlyMatcherResult`, doc-commented as server-side GM-only.
- F15: sentence split stays a regex on `. ! ? …` and blank lines. Recorded below as a deviation.

New tests: possessive anchors (straight and curly), anchor in 30 sources gives one finding, entity name at full public cap, F5 clean cases, F6, F7, F8 collision, F9 digits, F13 fail-closed, perf, stronger guard.

## Where the code differs from the spec

| Area | Spec says | Code now |
|---|---|---|
| Sentence split | Language-aware | Regex on `. ! ? …` and blank lines (F15) |
| Anchors | Scored with each source's windows | Separate global stage; do not extend verbatim/phrase findings |
| Findings | One per source | Merged across sources; `sourceIds: string[]` replaces `sourceId` |
| Tier 2 | Content-stem minimum as before | 3 content stems plus at least 1 stem absent from public text |
| Tokens | Words | Digit runs are tokens (F9) |
| Tier 1 | Maximal run compared once | Public-covered subspans subtracted, each piece re-qualified |
| Public corpus | Entity names with public texts | Entity names first, own budget `MAX_ENTITY_NAME_CHARS_TOTAL` |
| Result type | `clean` / `flagged` | Adds `check-failed` with `failure` reason; type names changed |
| Fingerprint | (as before) | All terms, tier, source ids, normalised passage |
| Work limits | Input caps only | Step budgets and hit caps with truncation reasons (`verbatim-steps`, `verbatim-hits`, `public-steps`, `public-cover`, `phrase-matches`, `entities`) |

New constants: `MIN_NONPUBLIC_STEMS`, `ANCHOR_REPEAT_MIN_SOURCES`, `ANCHOR_SMALL_CORPUS_WEIGHT_DIVISOR`, `MAX_RAW_PHRASE_MATCHES_TOTAL`, `MAX_ENTITY_NAME_CHARS_TOTAL`, `MAX_T1_STEPS_PER_SOURCE`, `MAX_T1_STEPS_TOTAL`, `MAX_T1_HITS_PER_SOURCE`, `MAX_PUBLIC_CHECK_STEPS`, `MAX_PUBLIC_COVER_INTERVALS`, `BIGRAM_SIZE`, `KEY_PACK_BASE`, `TIER_RANK`; `MIN_CONTENT_STEMS` 2 to 3.

## Not changed / open

- Reviewer cases 2 (common-word span "did not want to go back there at all", flags verbatim) and 10a (generic private text flags `In the dark forest the old man` and `well beneath the hill`) still flag; not in the round-2 list. Left for an owner/spec decision.
- S1 to S8 left for the separate spec round.
- `adv.ts` 7b/5x outcomes are as described; I did not have the reviewer's expected column, so I did not judge them beyond F9.
- Truncation under hostile input can produce `clean` (50k x 1M run reports `clean` with `verbatim-steps`). Callers must treat `truncated` as incomplete.

## Files

`constants.ts`, `hash.ts` (new), `index.ts` (rewritten), `prepare.ts`, `lang/en.ts`, `matcher.test.ts`, `perf.test.ts` (new), `mask-failure.test.ts` (new). Scratch copies of the reviewer scripts were run from `/tmp`, not added to the repo.
