# Review: GM-only content matcher, slice 1

Reviewer: Claude Opus, a subagent of the Manager. Builder: Claude Sonnet. Spec author: Claude Opus.
Scope: `apps/web/src/lib/engine/private-content-check/` (all files), checked against `openspec/changes/gm-only-content-flag/` (design.md sections 2.1 and 4, the spec, and tasks 1.1-1.9). This was a read-only review. The only repo file written is this note. The scratch scripts are outside the repo:
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\adv.ts`
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\perf.ts`

Both were run with `jiti` from `apps/web`, against the library as it stands, using invented fixtures.

## Verdict: REQUEST CHANGES

The core works. Near-verbatim copies are caught through case, punctuation, line-break, curly-quote and paragraph or dialogue breaks. GM notes are masked with offsets intact. Paraphrase is a clean miss, as documented. Output privacy is sound. Nothing in the app imports the library.

Two defects block approval:
- The function can throw and can take tens of seconds on inputs inside its own caps (F1).
- One anchor mention fans out into one finding per source (F3).

Several false-positive and miss findings below are cheap to fix now. Tuning them otherwise needs a spec decision.

## Required checks (real tail)

`npx vitest run src/lib/engine/private-content-check`:
```
 Test Files  1 passed (1)
      Tests  20 passed (20)
   Start at  18:34:47
   Duration  325ms (transform 46ms, setup 0ms, import 64ms, tests 131ms, environment 0ms)
```
`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
exit=0
```

Import check: a grep of `apps/web/src` for `private-content-check|matchPrivateContent` matches only the folder's own `index.ts` and `matcher.test.ts`. Nothing in the running app imports it.

## Findings

| # | File:line | Finding | Mark |
|---|---|---|---|
| F1 | `index.ts:211-235`, `index.ts:368-373` | **The matcher throws and goes quadratic within its caps.** The T1 run-start guard `j > 0 && i > 0 && ...` never prunes prose position `i = 0`, or private position `j = 0`. So every private position whose bigram matches the prose's first bigram extends a run of up to P tokens. Each run builds a `Hit` whose `terms` array is the whole run. Measured on repetitive text, with prose chars by private chars: 50k by 1M took 5.2 s; 200k by 1M took 50.9 s and then threw `RangeError: Invalid array length` at `index.ts:371` (`flatMap`). `Math.min(...hs)` at 368-369 would also throw once a group passes about 100k hits. This contradicts the done note's "never throws". Fix: drop the `i > 0`/`j > 0` exemption, treating out-of-range as a start. Bound total T1 work per source, as T2 already does with `MAX_RAW_PHRASE_MATCHES`. Cap `terms` per hit at `MATCHED_TERMS_MAX` when the hit is created. Replace the spreads with loops. Add a test that feeds capped-size repetitive input and asserts no throw and a time budget. | fix-now |
| F2 | `index.ts:158` | **Entity names drop out when the public corpus hits its cap.** Entity names are appended after `publicTexts`, so a 1M-char public corpus truncates them away. Public entity names then become anchors. Measured: "Corvin Hale" is an entity, yet it flagged as an anchor (score 4) once the public text was filled. Fix: process `publicEntityNames` first, or give them a separate budget. | fix-now |
| F3 | `index.ts:330-336`, `index.ts:343` | **One anchor mention fans out into one finding per source.** An anchor present in N sources adds a hit to every one of those sources, and windows are scored per source. Measured: one mention of a name found in 30 sources gave 30 identical findings. This crowds out the 100-finding cap (`index.ts:403`) and differs from design section 4's "best segment per window". Fix: attribute each prose occurrence to one source, chosen deterministically (for example the lowest id, or the source with most hits in the window). Alternatively, merge identical-span findings into one finding with a source list. | fix-now |
| F4 | `index.ts:303-308, 328`; `prepare.ts:107-108` | **Possessive anchor miss.** Private text says "Vexmor" and "Ilvara". Prose saying "Vexmor's men met Ilvara's guard" is **clean**: `lower` keeps the internal `'s`, and anchors are looked up by exact `lower`. Fix: key anchor stats and lookups on `lower.replace(/'s$/, '')`, the same strip the stopword check already uses at `prepare.ts:112`. | fix-now |
| F5 | `index.ts:238-300`, `constants.ts` (`MIN_CONTENT_STEMS`) | **T2 false positives on common phrasing.** Any 3-gram with 2 content stems that the private text also uses scores 2 and flags alone. Benign hits seen: "well beneath the", "I'm not sure", and "sewn inside the [cloak]" against "sewn inside the altar cloth". Contractions (`i'm`, `don't`, `didn't`) are not stopwords, so they count as content words. Fix now: add the common contractions to `lang/en.ts`. The broader fix is a spec decision (see S2). | fix-now (contractions); owner-decision (threshold) |
| F6 | `index.ts:225` | **T1 public-containment escape.** Prose that quotes a public sentence plus one more shared word ("...each spring and") is no longer contained in public text, so the whole run flags at weight 3. The private fact was public all along. Fix: subtract public-contained sub-spans and re-check what remains against the 24-char and 2-content-word rules, instead of testing the maximal run only. | fix-now |
| F7 | `index.ts:205, 215` | **T1 misses after more than 8 repeats of the first bigram.** When the secret's first bigram ("Her ledger") already appears more than 8 times earlier in the prose, the true start position is not stored. Later positions are pruned as "not a run start", so T1 misses. In this test T2 still caught it (score 2), so the effect is a weaker tier, not a leak. It is documented, but the fix for F1 should also give the run-start a fallback (index every position whose predecessor differs). | fix-now (with F1) |
| F8 | `index.ts:371-384` | **Fingerprints collide across different findings.** Terms are sorted, then truncated to 12, before hashing. Two different verbatim findings from the same source whose first 12 sorted stems agree get the **same fingerprint**. This was measured and confirmed: two runs ending "mike november" and "zulu yankee" produced equal fingerprints. A story-scoped dismissal of one would silently suppress the other. The 64-bit FNV-style hash itself makes accidental collision negligible (about 2^-32 at around 65k findings), so the risk lies in the truncation, not in the hash. Fix: hash the full sorted, de-duplicated term set, capping only the returned `matchedTerms`. | fix-now |
| F9 | `prepare.ts:47` (TOKEN) | **Numbers are invisible.** Digits never start a token, so a secret code or date ("4471", "1203") cannot match. Runs differing only in digits ("code 1111" against "code 9999") match as verbatim. The spec's regex shares this flaw, so the decision belongs to the owner (see S3). | owner-decision |
| F10 | `index.ts:324`, `index.ts:323` | Literals outside `constants.ts`: `weight /= 2` (the halving factor) and `s.ids.size >= 2` (the repeat-source count). Move both to constants. The stemmer's `3`/`4` literals in `lang/en.ts:28-42` are linguistic rules, not thresholds; they are acceptable where they are. | fix-now |
| F11 | `matcher.test.ts:150` | Tautological assertion: `expect(s('burying')).toBe(s('bury') === 'bury' ? 'bury' : s('burying'))` always passes when `s('bury') !== 'bury'`. Assert the actual expected value instead. | fix-now |
| F12 | `matcher.test.ts:198-206` | The constants test only rejects `THRESHOLD|MIN_CHARS|MAX_*` names assigned a number. It cannot catch an inline literal such as F10. Task 1.1 asks for a grep-style guard; at least add one that flags numeric literals in comparisons in `index.ts`, with an allowlist for 0 and 1. | fix-now |
| F13 | `prepare.ts:39` | `maskGmNotes` silently `continue`s when a note's text cannot be found in the prose. The failure mode is a false positive on the GM's own note, not a leak, but it is silent. Fall back to masking by paragraph boundaries, or report it in `truncationReasons`. | fix-now |
| F14 | `index.ts:73-85` | The GM-only nature of the type is stated only in comments. Rename it to `GmOnlyFinding` / `GmOnlyMatcherResult`, or brand it, so that a later slice logging it or returning it to a client is visible in review. | fix-now |
| F15 | `prepare.ts:49` | Unlisted deviation: sentences are split with a regex, not with `Intl.Segmenter` as design section 2.1 says. I accept it, because the regex is more deterministic across ICU versions. Side effect: "Mr. Vexmor" makes Vexmor sentence-start. Record it in the done note and design. | owner-decision (record) |

## Adversarial results

Invented setting. Public text and entity names were present, and the public corpus was large enough (at least 200 content tokens) unless stated otherwise.

| Case | Expectation | Result | Verdict |
|---|---|---|---|
| 1a Upper-case and punctuation copy | flag | verbatim, score 3 | hit |
| 1b Extra spaces and line breaks | flag | verbatim, score 3 | hit |
| 1c Curly quotes (prose and source) | flag | verbatim, score 3 | hit |
| 1d One word changed | flag | verbatim on the unchanged tail | hit |
| 2 A 24+ char span of common words ("did not want to go back there at all") | ideally not | verbatim, score 3 | false positive |
| 3a Phrase split by a paragraph break | flag | verbatim, score 3 | hit |
| 3b Phrase split by a dialogue tag | flag | verbatim plus phrase, score 5 | hit |
| 4 Private fact identical to public text | no flag | clean | correct |
| 4b Public sentence plus one shared extra word | no flag | verbatim, score 3 | false positive (F6) |
| 5a Possessive of an entity next to private names | flag private names only | anchor (Ilvara and Greywater), entity ignored | correct |
| 5b Private names only in possessive form | flag | clean | **miss (F4)** |
| 5c The same names, plain | flag | anchor, score 2 | hit |
| 5d Private names that prefix-extend entity names | flag | anchor, score 2 | hit (no false prefix suppression) |
| 6 Private names only at sentence start | documented miss | clean | miss, documented |
| 7a Secret number or date | flag the number | phrase hit on the surrounding words only; digits ignored | miss on the secret itself (F9) |
| 7b Same sentence with different digits | arguably not | verbatim, score 3 | false positive (F9) |
| 8a Private source is one name | flag only if repeated | clean (no mid-sentence capital) | miss, expected by design |
| 8b Private source is "Ask Morwenna Dunrae." | flag | anchor, score 2 | hit |
| 9 More than 8 repeats of a later bigram, then the secret | flag | verbatim plus a separate phrase false positive on "sewn inside the" | hit, plus a false positive (F5) |
| 9b More than 8 repeats of the secret's first bigram | verbatim | phrase only (score 2) | T1 miss, T2 caught it (F7) |
| 10a Benign chapter against a generic-vocabulary private note | no flag | verbatim, score 5 ("In the dark forest the old man...") | false positive |
| 10b Benign chapter against the real secret | no flag | phrase, score 2 ("well beneath the") | false positive (F5) |
| 10c Dialogue "I'm not sure" / "Don't go" | no flag | phrase, score 2 ("I'm not sure") | false positive (F5) |
| 10d Title-case markdown headings ("History", "Background") in 2 sources | no flag | clean | correct (a sentence-start heading never earns a mid-sentence capital) |
| P Paraphrase of the secret | documented miss | clean | miss, documented; not counted |
| F2 Entity names after the public cap | no flag | anchor on an entity name, score 4 | false positive (F2) |
| G One anchor present in 30 sources | 1 finding | 30 findings | defect (F3) |
| J Two different findings, same first 12 sorted terms | different fingerprints | equal fingerprints | defect (F8) |

Performance (single run, this machine):
- Varied 200k-char prose against 500 sources of 2k chars each: 312 ms.
- Repetitive text, prose chars by private chars:

| Prose | Private | Time | Outcome |
|---|---|---|---|
| 2k | 20k | 22 ms | ran |
| 20k | 200k | 477 ms | ran |
| 50k | 1M | 5.2 s | ran |
| 200k | 1M | 50.9 s | **threw** (F1) |

- A realistic paragraph repeated 1000 times on both sides: 1.4 s.

Summary: 13 hits, 4 misses (one documented and expected, one by design, one F4, one F9 on digits), 9 false positives or defects.

## Rulings on the listed deviations

| Deviation | Ruling | Reason |
|---|---|---|
| GM notes masked in place, not stripped | **Accept** | Masking with spaces keeps offsets valid and reuses the same recognizer. Design section 2.1 already says masking. Fix the task text, and see F13. |
| NFKC with an offset map | Accept | Required for correct offsets. Tested, including non-BMP characters. |
| Order-insensitive T2 | **Needs spec change** | It catches reordered phrases (tested). It also widens T2, which is already the main false-positive source (F5). Accept it only together with the S2 tightening. |
| Hyphens split tokens | Accept | It is consistent with joining across a line break. The miss ("harbor-master" against "harbormaster") is documented. Update the spec's token regex. |
| About 170 stopwords rather than about 300 | Needs spec change | The list is generic (rule 1 is fine) but lacks contractions, which feeds F5. Either add contractions and accept a list of about 200, or meet the spec's 300. |
| Stemmer folds a final silent e | Accept | It makes forms such as name/names/named agree; it is deterministic and generic. |
| Non-cryptographic fingerprint | **Accept the hash, reject the term truncation** | 64 bits is plenty for dismissal keys and keeps the library pure. The collision risk is the truncation to 12 terms (F8), not the hash. The spec should drop sha256 or allow this hash. |
| Missing `checkChapter`, source registry, public-corpus builder, Zod finding schema | Accept as out of slice | Tasks 1.4, 1.5 and 1.8 are left open. The Zod schema must arrive with 1.8, before any persistence. |
| Anchors must be capitalised in the prose too | Accept | It reduces false positives. Combined with the sentence-start rule, it misses names that only start sentences (documented). |
| Tiny-corpus halving | Owner-decision | It is a reasonable guard, but new stories with little public text will get almost no anchor flags. Make it visible in the UI later. |
| Regex sentence split instead of `Intl.Segmenter` (unlisted) | Accept, record it | See F15. |

## Purity and determinism

- No I/O, `Date`, randomness or locale calls.
- `toLowerCase` is locale-independent.
- `.sort()` sorts by code unit.
- The findings sort is total (start, end, sourceId).
- `maskGmNotes`'s regex (`GM_NOTE_LEAD_IN`) and the token, sentence and hyphen regexes are linear; there is no catastrophic backtracking.
- A determinism test exists.

On complexity:
- T2 and T3 are near-linear.
- The T3 `covered` scan is O(hits per source) per anchor occurrence, which is fine at normal sizes.
- T1 is the exception (F1). The `publicComparable.includes` call per run is O(1M) each. It is fine for the few runs real text yields, but it compounds F1 on repetitive input.

Behaviour at each cap:
- prose: prefix-truncated after masking;
- sources: first 500;
- private chars: per-source prefix until the budget runs out;
- public chars: prefix, with entity names cut first (F2);
- phrase matches: the per-source loop breaks at 20k;
- findings: truncated after sorting, so later prose positions are dropped first.

Every cap sets `truncationReasons`. None throws, apart from the F1 path.

## Privacy of the output

A finding carries no private text beyond what the match needs:
- `passage` is a slice of the masked prose.
- `matchedTerms` are prose stems or prose names that matched, at most 12 of at most 64 chars.
- `sourceId` is opaque.

The header comment in `index.ts:22-25` says that matchedTerms "derive from GM-only text". They are in fact taken from prose tokens, which is safer still, but they are GM-only by implication because they reveal what matched. The remaining risk is a later slice logging or returning the result; see F14.

## Rule 1

Clean. The stopwords are generic English function words; no genre, universe or media terms were seen. The anchor logic uses only capitalisation, frequency and public absence. Language goes through a `LANGS` dispatch table (`lang/index.ts`).

## Tests and constants

- The 20 tests pass. Most test what they claim.
- The exceptions are `matcher.test.ts:150` (F11) and the weak constants guard (F12).
- The thresholds live in `constants.ts`, except for the two literals in F10.
- No test covers: possessive anchors, the per-source fan-out, a capped-size performance or no-throw run, entity names past the public cap, or fingerprint distinctness.

## Spec problems

These come from the same model family as the spec's author (Claude Opus), so the Manager should weigh them with that in mind or have them checked by a different model.

- **S1. "Span not contained in public" is undefined for maximal runs.** Design section 2.1 should say that public-contained sub-spans are removed and the remainder is re-tested (F6).
- **S2. T2 is too permissive at 2 content stems in a 3-gram.** That bar flags everyday phrasing (F5), and order-insensitivity widens it further. Options:
  - require 3 content stems;
  - require at least one stem absent from public text;
  - require 2 or more distinct T2 keys per window before a phrase alone flags.
  Owner-decision; the recommendation is the "one non-public stem" rule.
- **S3. The token regex `\p{L}[\p{L}\p{N}'’-]*` excludes standalone numbers**, so secret codes and dates are invisible by design (F9). Decide whether digit tokens of 3 or more characters join tokens and anchors.
- **S4. `suppressionKey = sha256(sourceKind|sourceRef|sorted stems)`, combined with the 12-term cap, collides** (F8). The spec should hash the full term set and decouple the key from the display cap. It should also allow a non-crypto 64-bit hash, so the library stays browser-pure.
- **S5. The spec is silent on multi-source attribution** of one occurrence (F3).
- **S6. Design section 2.1 says `Intl.Segmenter`.** The ICU version varies by runtime, which works against determinism. Prefer the regex rule and write it down.
- **S7. The tasks say "strip GM notes" while design section 2.1 says "mask".** Align them on mask.
- **S8. The spec asks for about 300 stopwords but gives no guidance on contractions;** the count matters less than coverage.

## Open questions for the owner

1. T2 tightening (S2): which option?
2. Should numbers be matchable (S3)?
3. Keep the tiny-corpus anchor halving?
