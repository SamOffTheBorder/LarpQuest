# Done: GM-only content matcher, slice 1

Builder: Claude Sonnet. Needs review by a different model (not yet reviewed).

## Built
Folder `apps/web/src/lib/engine/private-content-check/` (path from the spec):
`constants.ts`, `lang/en.ts`, `lang/index.ts` (dispatch table), `prepare.ts` (normalise, tokenise, GM-note masking), `index.ts` (`matchPrivateContent`, pure), `matcher.test.ts` (20 tests, made-up fixtures inline). `tasks.md` ticked 1.1, 1.2, 1.3, 1.6, 1.7, 1.9; 1.4, 1.5, 1.8 left open. No other file touched.

## Algorithm
1. Mask GM-note paragraphs with spaces (via `extractGmNotes`), cap prose, NFKC per code point with an offset map back to the original prose; curly quotes folded, soft hyphens dropped.
2. Tokenise (hyphen splits a word, a hyphen at a line break joins); light English stem; generic English stopwords; sentence index per token.
3. Public corpus = public texts plus entity names (tokens, stems, comparable string).
4. T1: index prose word bigrams; stream each private source; extend maximal shared word runs; keep if >= 24 chars, >= 2 content words, not contained in public text. Weight 3.
5. T2: order-insensitive stemmed 3..6-word keys (>= 2 content stems); prose indexed, private streamed; candidate keys then checked against public text lazily. Overlaps merged. Weight 2.
6. T3: private words capitalised in >= 80% of occurrences with one mid-sentence capital, length >= 3, absent from public tokens/stems (entity names are public). Weight 1, or 2 if in >= 2 sources and length >= 4; halved when public corpus < 200 content tokens. Prose side must also be capitalised.
7. Score each two-sentence window per source (distinct anchors once, anchors inside T1/T2 spans ignored); >= 2 flags; consecutive flagged windows merge into one finding.
8. Finding: tier, sourceId, start/end, passage (prose slice), score, matchedTerms (<= 12 x 64 chars, GM-only), fingerprint = 64-bit non-cryptographic hash of tier|source|sorted terms (no offsets, so stable under unrelated edits).

## Complexity and caps
About O(P + G + U) hashing plus O(P*k) run extension (k = 8 positions per key); phrase keys sort <= 6 items. Memory O(prose) plus candidate keys. Caps (constants.ts): prose 200k chars, 500 sources, 1M private chars, 1M public chars, 100 findings, 20k raw phrase matches per source. A cap truncates to a prefix and sets `truncated` plus `truncationReasons`; never throws.

## Documented misses
Paraphrase (asserted by test), synonyms, implication, translation, non-English text (CJK tokens become huge words, so only verbatim fires), "harbor-master" vs "harbormaster", private names that are sentence-start-only, a secret built only from public words, runs of one word, a prose position beyond 8 repeats of one key.

## Spec problems and deviations (choices I made)
- Offsets: `stripGmNotes` removes and re-joins paragraphs, so offsets shift. I used `extractGmNotes` (same module, same recognizer) to locate and mask in place instead. Spec 2.1 says masking; task text says strip. Needs owner/reviewer confirmation.
- NFKC can change string length; spec says offsets stay valid. I keep a per-character map.
- T2 is order-insensitive (sorted stems) so "reordered" can match; the spec says "n-gram" only. Also this makes T2 slightly broader than the spec text.
- Final silent-e is folded in the stemmer (name/names/named agree). Spec's suffix rules alone give "horses" -> "hors" vs "horse".
- Stopwords: about 170, not about 300. Tokens split on hyphens (spec's token regex keeps them).
- Anchors must be capitalised in the prose too, and need one mid-sentence capital in private text; a name that only ever starts sentences in private text is not an anchor (spec says "not only at sentence start").
- A tiny public corpus halves anchor weight, so two anchors do NOT flag there (tested). Real stories with little public data will see few anchor flags.
- Fingerprint uses a non-cryptographic hash (spec says sha256 and `node:crypto` is not pure-browser); swap in slice 1.8/2 if sha256 is wanted. Because terms are capped and sorted, adding unrelated terms to a finding can change its fingerprint.
- `checkChapter` shape (1.8), source registry (1.4), public-corpus builder (1.5), Zod schema, `sourceRef` formats were not built: this slice takes plain ids and strings.
- Spec's "12 stems of 64 chars" applies to T1 terms too; T1 terms are content stems of the run, so a long verbatim run yields many stems, truncated to 12 alphabetically.

## Checks (from apps/web)
- `npx vitest run`: Test Files 212 passed (212); Tests 2754 passed | 1 skipped (2755).
- `npm run typecheck`: `tsc --noEmit` finished with no errors.
Not run: `npm run build` (forbidden).

## Open questions for the owner
Confirm the order-insensitive T2 and the mask-via-`extractGmNotes` approach before slice 1.8 wires them.
