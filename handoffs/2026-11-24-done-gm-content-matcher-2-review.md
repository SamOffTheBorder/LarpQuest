# Review, round 2: GM-only content matcher

- Reviewer: Claude Opus (subagent). Builder: Claude Sonnet. Spec author: Claude Opus.
- Code: `apps/web/src/lib/engine/private-content-check/`
- Builder note: `handoffs/2026-11-24-done-gm-content-matcher-2.md`. Round 1: `handoffs/2026-11-24-done-gm-content-matcher-review.md`.
- Date: 2026-11-24

## Verdict: REQUEST CHANGES

Round 2 fixes most of round 1. F1 (the blow-up) is gone: the worst hostile input now takes about 250 ms where it used to take 50.9 s and then throw a RangeError. F2 to F8 and F10 to F14 are fixed and I confirmed each one.

Three items block approval:

1. **A budget-truncated run can return `clean`.** I reproduced this twice, once on an ordinary non-attacker chapter where the real secret was missed (judgements a and b).
2. **Digit tokens create new false positives** (judgement d).
3. **Negative tests cannot tell `clean` from a swallowed exception** (judgement e).

All three are small code changes.

## Checks run (read-only)

- `npx vitest run src/lib/engine/private-content-check`: 3 files, 31 tests, all passed.
- `npm run typecheck`: exit 0, no errors anywhere. The `scripts/measure-code-checks*.ts` errors are gone, presumably fixed by the other round. `grep -c private-content-check` on the output gives 0.
- Scratch scripts, invented content only, run with `node_modules/.bin/jiti`. They are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r2\`:
  - `adv.ts` and `perf.ts`: round-1 scripts adapted to the renamed types.
  - `digits.ts`: new.
  - `budget.ts` and `budget2.ts`: new.

## F1 to F15 re-check

| # | Round-1 finding | Round 2 | Evidence |
|---|---|---|---|
| F1 | Blow-up on large or repetitive input | Fixed | See the perf table: 247 ms and 256 ms for the two hostile inputs, previously 5.2 s and 50.9 s plus a RangeError. The budgets introduce (a) and (b) below. |
| F2 | Entity names dropped at the public cap | Fixed | Case F is clean. Entities have their own budget. |
| F3 | One finding per source; duplicates | Fixed | Case G gives one finding listing 30 `sourceIds`. This deviates from the spec; see S10. |
| F4 | Possessive anchor miss | Fixed | Cases 5a and 5b now hit. Anchors are keyed on `base`. |
| F5 | Anchor false positive on common capitalised words | Fixed | Case 10c is clean. |
| F6 | T1 public-containment escape | Fixed | Case 4b is clean. Covered subspans are subtracted and each remaining piece is re-qualified. |
| F7 | Phrase tier miss | Fixed | Case 7a gives a phrase hit. Case 7b gives a verbatim hit, which is correct: the prose reuses the private wording. |
| F8 | Fingerprint collisions | Fixed | Case J gives different fingerprints. |
| F9 | Digits invisible | Reversed: digits are now tokens | New false positives; see (d). |
| F10 | Literals outside constants | Fixed | Added `ANCHOR_REPEAT_MIN_SOURCES` and `ANCHOR_SMALL_CORPUS_WEIGHT_DIVISOR` (`index.ts:578-581`). |
| F12 | No literal guard | Fixed | `numericLiterals` guard over `index.ts` and `prepare.ts`, with a self-test (`matcher.test.ts:283-286`). |
| F11 | Tautological stem assertion | Fixed | |
| F13 | Silent mask skip | Fixed | Now throws `GmNoteMaskError`, which leads to `check-failed`/`gm-note-mask`. Tested in `mask-failure.test.ts`. |
| F14 | GM-only type not visible | Fixed | Types renamed. |
| F15 | Regex sentence split | Recorded | Accepted, as in round 1. |

## Adversarial table (adv.ts, round 2)

| Case | Result | Desired | Verdict |
|---|---|---|---|
| 1a-1d | hit | hit | ok |
| 2 (24-char span of common words) | verbatim "did not want to go back there at all", score 3 | clean | **still a false positive**; see (c) |
| 3a, 3b | hit | hit | ok |
| 4, 4b | clean | clean | ok (F6) |
| 5a, 5b, 5c, 5d | hit | hit | ok (F4) |
| 6, 8a | miss | miss (out of scope by design) | ok |
| 7a | phrase hit | hit | ok |
| 7b | verbatim hit | hit | ok |
| 8b | hit | hit | ok |
| 9, 9b, 9c | single finding | single finding | ok |
| 10a (generic private text) | verbatim "In the dark forest the old man" plus phrase "well beneath the hill" | clean | **still a false positive**; see (c) |
| 10b, 10c, 10d | clean | clean | ok |
| P, F | clean | clean | ok (F2) |
| G | 1 finding, 30 sourceIds | 1 finding | ok |
| J | fingerprints differ | differ | ok |
| PERF varied, 200k prose x 500 sources | 308 ms, clean | | ok |
| PERF repetitive worst case | 538 ms, **`clean` with `public-steps,verbatim-steps`** | must not read as clean | **evidence for (a)** |
| PERF many anchors | 306 ms, flagged, `phrase-matches`; one verbatim finding with 500 sourceIds | | ok |

## Perf table (perf.ts), with both hostile inputs

| prose x private | time | status | findings | truncation reasons |
|---|---|---|---|---|
| 2k x 20k | 23 ms | flagged | 1 | none |
| 10k x 100k | 36 ms | flagged | 1 | verbatim-steps |
| 20k x 200k | 57 ms | flagged | 1 | verbatim-steps |
| **50k x 1M (hostile input 1)** | **247 ms** | flagged | 1 | verbatim-steps |
| 200k x 20k | 47 ms | flagged | 1 | verbatim-steps |
| **200k x 1M (hostile input 2)** | **256 ms** | flagged | 1 | verbatim-steps |
| paragraph x50 | 13 ms | flagged | 1 | phrase-matches |
| paragraph x200 | 24 ms | flagged | 1 | phrase-matches |
| paragraph x1000 | 82 ms | flagged | 1 | phrase-matches, verbatim-steps |

These agree with the builder's 338 ms and 323 ms, each with `verbatim-steps` and one finding.

One error in the builder note: its line 63 says the 50k x 1M run reports `clean`. Its own table says 1 finding, and my run gives `flagged`. Please correct the note.

`verbatim-steps` already trips at a modest 10k x 100k. The budget is reached on ordinary-size inputs, not only hostile ones, which matters for (b).

## Judgements

### (a) Can a truncated run be mistaken for a clean chapter? Yes. Fix-now.

`index.ts:660` sets `status: findings.length > 0 ? 'flagged' : 'clean'` whatever `truncated` or `truncationReasons` say. The PERF worst case returns `clean` with `public-steps,verbatim-steps`, and `budget2.ts` returns `clean` on a chapter whose secret was never checked (see b). A caller reading `status`, which is what a status field is for, will treat a partial check as a pass. A boolean beside it is easy to miss.

**Required:** add a distinct status, for example `incomplete`, that the type system forces callers to handle. It is returned whenever a work-budget reason fired (verbatim-steps, public-steps, phrase-matches, findings cap, sources or size caps) and no finding was produced. When findings exist, `flagged` can stay, with the reasons attached.

Callers (the later publish-gate slice) must treat `incomplete` like `check-failed`, never as `clean`. Add a test that a budget-tripping input never returns `clean`.

### (b) Can an attacker-free repetitive chapter exhaust the budget and skip the real check? Yes. Fix-now (same fix as a, plus one change).

`budget.ts` and `budget2.ts` use the same secret throughout. A GM source placed last says "the captain is the traitor", and the prose repeats it word for word. The phrase tier cannot find it because every stem is public, so only the verbatim tier can.

| Scenario | status | findings | reasons | secret |
|---|---|---|---|---|
| Ordinary prose 20k / 60k / 190k, 199 notes x 4900 chars | flagged | 1 | phrase-matches | found |
| Song refrain x40 / x200, lyrics sheet, with and without 190 notes | flagged | 2 | some phrase-matches | found |
| Chant x500, x2000, lyrics sheet x50 to x2000 | flagged | 2 | verbatim-steps (x2000) | found |
| Dialogue repeated x100 / x1000, 199 notes | flagged | 1 | none | found |
| Chant x2000, lyrics copied into 12 GM notes, secret source last | flagged | 2 | verbatim-steps | **MISSED** |
| Same, secret source first | flagged | 3 | verbatim-steps | found |
| Public song (lyrics also in public text), 1 or 4 lyric notes, secret last | flagged | 1 | verbatim-steps | found |
| **Public song, 12 lyric notes, secret last** | **clean** | **0** | verbatim-steps | **MISSED** |

The last row is the failure (b) asks about. The chapter is ordinary: a public song, its lyrics pasted into several GM notes, and one real secret. The result is `clean`, with no finding, and the secret was never compared.

Two mechanisms in `sharedRuns` and its caller cause it:

1. `steps++` is charged before the run-start guard (`if (j>0 && i>0 && s[j-1]===pIds[i-1]) continue`). Every non-start candidate inside a repeated stretch still costs budget, so repetitive text burns the total budget quadratically in the number of repeats.
2. When `MAX_T1_STEPS_TOTAL` is reached, the sources loop breaks. Every later source gets no verbatim pass at all. Which sources are skipped depends on source order, which is arbitrary.

The phrase tier has the same shape: `MAX_RAW_PHRASE_MATCHES_TOTAL` breaks its sources loop. It fired on every run with 199 ordinary notes, though there the secret was still found by the verbatim tier.

**Required:**
- (a) above, so that this case reports `incomplete` and not `clean`.
- Charge the step only after the run-start guard passes, or collapse repeated identical runs before enumerating them.
- Rather than breaking the loop, spread the remaining total budget across the remaining sources (for example, a minimum per-source allowance) so that one repetitive source cannot starve the others.

### (c) Cases 2 and 10a: code fix or spec change? Spec decision first, then an optional code switch.

Both flag because the private note shares at least 24 characters of ordinary prose with the chapter: "did not want to go back there at all" and "In the dark forest the old man". The verbatim tier, as specified (24 chars and 2 content tokens, minus spans covered by public text), treats any shared wording as a leak. Under that rule these are correct by spec. The spec cannot tell a generic shared clause from a quoted secret.

Code option: require each verbatim piece to contain at least one content token that is absent from public text, the same rule as the phrase tier's `MIN_NONPUBLIC_STEMS`. Both cases then pass whenever the public corpus contains those common words, which a real public corpus will. The cost is that a secret written entirely in words the public text also uses ("the captain is the traitor") is no longer a verbatim hit. That is exactly the secret `budget.ts` relies on, and nothing else in the matcher would catch it.

That trade-off is a product decision. I mark it **owner-decision (spec)**, with this recommendation: keep the strict rule, but drop verbatim pieces whose content tokens are all among the N most frequent public stems. That is a narrower filter than the non-public rule. The builder did not have to fix this in round 2.

### (d) F9, digits as tokens: new false positives? Yes. Fix-now (calibration).

`digits.ts` results:

| Case | Result | Judgement |
|---|---|---|
| D1 year phrase | clean | ok |
| D2 counts "12 guards, 40 horses and 3 wagons" | verbatim | borderline: a real copy of the note's wording |
| D3 "At 10 o'clock on day 3" | phrase | false positive |
| D4 "Day 4 of 30" | phrase, terms 30, 4, day | false positive |
| D5 dice "2 d 6 ... 3 d 8 for 15 damage" | phrase | false positive |
| D6 "1 2 3 ... 16" | verbatim | false positive |
| D7 "12 March 1203 and 14 March 1203" | phrase | borderline |
| D8 "300 gold and 25 silver" | phrase | borderline |

Cause: digit runs are not stopwords, so each one counts as a content stem, and small numbers are rarely in the public corpus. Two or three small numbers therefore satisfy `MIN_CONTENT_STEMS`, `MIN_NONPUBLIC_STEMS` and `VERBATIM_MIN_CONTENT_TOKENS` on their own.

**Required:** count digit-only tokens as non-content for the content and non-public minimums, or count at most one. Also require at least one alphabetic content stem per phrase key and per verbatim piece. Keep digits as tokens so that matching sees them, which keeps the F9 gain for "code 1111" against "code 9999". Add D4 and D6 as negative tests.

### (e) Does the never-throws wrapper hide programmer errors in tests? Yes. Fix-now.

`matchPrivateContent` (`index.ts:290-296`) catches every exception and returns `check-failed`/`internal-error`. About a dozen negative tests in `matcher.test.ts` assert only `expect(r.findings).toHaveLength(0)` (lines 66, 75, 83, 93, 99, 107, 118, 217, 224, plus the verbatim-filter checks at 49, 236 and 263). If `run()` threw a TypeError, each of these would still pass. Only a few tests (around lines 119 and 193) assert `status === 'clean'`. `perf.test.ts` correctly asserts `not.toBe('check-failed')`.

**Required:** route all tests through a helper that fails on `check-failed` unless the test expects it. Alternatively, export the inner function, or add a test-only rethrow option, so that unit tests call the code without the wrapper. In production, keep logging `internal-error` with the error class (not the text) so that it is visible.

## Fix-now list for round 3

1. Add an `incomplete` status. Never return `clean` after a work-budget reason fires. Test it with the `budget2.ts` 12-lyric-note shape. (a, b)
2. In `sharedRuns`, charge steps after the run-start guard. Allocate the total budget across sources instead of breaking the loop. Apply the same to the phrase-tier total. (b)
3. Treat digit-only tokens as non-content for the minimums. Add D4 and D6 as negative tests. (d)
4. Add a test helper asserting `status !== 'check-failed'`, or call the code unwrapped in tests. (e)
5. Correct line 63 of the builder note.

Owner-decision: (c), the verbatim tier on generic shared prose (cases 2 and 10a). See the recommendation above.

## Spec problems (from Claude Opus, the same model family as the spec author; weigh accordingly)

S1 to S8 from round 1 still stand, except that S3 (digits) is now answered by the code and needs the calibration in (d) written into the spec. New:

- **S9: the result type has no incomplete state.** The spec defines `clean | flagged | check-failed` and budgets, but does not say what status a budget-truncated run gets. That gap is the root of (a). The spec should require `incomplete` and say callers must treat it like `check-failed`.
- **S10: one finding per source against merged findings.** The spec says one finding per source. The code merges identical passages and lists their `sourceIds` (the F3 fix), which is better for GM review. Update the spec to match.
- **S11: the budget-allocation policy is not specified.** The spec gives budgets but no fairness rule, so "break when the total is spent" is spec-conformant even though it starves later sources (b). Specify per-source fairness, or a minimum allowance.
- **S12: the token definition does not address digits.** Write in whether digits count as content and how much weight they carry (see d).
- **S13: the generic-prose verbatim rule.** The spec's verbatim tier flags any shared clause of 24 or more characters. Cases 2 and 10a show this needs an explicit position (see c).
