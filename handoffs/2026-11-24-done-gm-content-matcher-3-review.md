# Review, round 3: GM-only content matcher

- Reviewer: Claude Opus (Reviewer subagent). Builder: Claude Sonnet. Spec author: Claude Opus.
- Reviewed: `apps/web/src/lib/engine/private-content-check/` (index.ts, constants.ts, matcher.test.ts, perf.test.ts) against `handoffs/2026-11-24-done-gm-content-matcher-3.md` and judgements (a)-(e) from round 2.
- Verdict: **REQUEST CHANGES**. Status handling (a) is correct, and the fair budget (b) fixes the cross-source song case. Two fix-now problems remain. A real secret at the end of a moderately sized repetitive note is still starved inside its own source. Ordinary large note corpora now return `incomplete` instead of `clean`. The common-word filter (c) can return a hard `clean` on a real secret; that one is for the owner to decide.

## Checks run

| Check | Result |
|---|---|
| `npx vitest run src/lib/engine/private-content-check` | 3 files, 37 tests passed |
| `npm run typecheck` | exit 0 |
| Scratch scripts (invented content only), run with `node_modules/.bin/jiti` from apps/web | budget, budget2, digits, adv, perf, r3extra: results below |

Scratch scripts are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r2\`. I did no build, ran no dev server or database, made no model calls, and edited nothing in the repo except this note.

## (a) No `clean` after truncation: PASS

`index.ts` lines 720-728 set `incomplete = reasons.size > 0`, and status is `flagged` if there are findings, else `incomplete` if any reason is set, else `clean`. Every truncation adds a reason: input caps, public-steps, verbatim-steps and phrase-matches. No tier can therefore return `clean` once truncation has happened. Scratch confirmation:
- the public-cap case F and the perf repetitive worst case both return `incomplete`;
- no truncated run returned `clean`.

`MAX_POSITIONS_PER_KEY` (8) still drops prose positions without a reason. It loses locations only, never detection, because the key still hits and its non-public stems are the same. That is acceptable.

## (b) Fair budget: cross-source fixed; same-source starvation remains (fix-now)

**What works.** `fairShare` is used in the T1, public-cover and phrase loops, and none of them breaks on the total any more. Skipped candidates cost 1 step per 16, so skips are bounded at 16 x budget. The extra work is bounded by the per-source minimums, at most 500 x 20k steps. Timings stay well under the 20 s test budget, at 1 s or less for every scratch case.

| Case | Round 2 | Round 3 |
|---|---|---|
| Public song, secret in 1 / 4 / 12 lyric notes | `clean`, missed | flagged, found (12 notes: 508 ms) |
| Chant x2000 in 12 lyric notes, secret last | missed | flagged, found |
| perf 2k-200k x 20k-1M (secret in a separate note) | flagged | flagged, now with `verbatim-steps` noted |
| Hostile repetitive worst case | finding | `incomplete` (907 ms) |

The deviation (1 step per 16 for skips rather than zero) does not reintroduce starvation across sources. Each source keeps its own minimum, and the skip cost is charged to that source's own share.

**Fix-now B1: starvation inside one source.** The per-source share is spent from the front of the source. A secret placed after a long repetitive stretch in the *same* note is never reached:

| Private note (repetitive filler + secret) | Prose | Result |
|---|---|---|
| 1M chars, secret at start | 5k | flagged |
| 1M chars, secret in the middle or at the end | 5k | `incomplete`, no finding |
| 200k chars, secret at end | 5k | `incomplete`, no finding |
| 50k chars, secret at end | 5k repetitive | `incomplete`, no finding |
| 1M filler note + secret in a *separate* note | 5k | flagged |

`incomplete` is the honest answer here, and it is safe because it is never `clean`. On whether a real verbatim leak inside a huge repetitive private corpus is now missed: yes, as a finding, though not silently. The 50k case worries me more than the 1M case. A 50k note with a repeated block (a pasted table, a song, a list) is plausible, and the leak is a true verbatim copy that round 2 caught.

Recommendation (any one):
- dedupe candidates by `(source offset delta)` so a periodic run costs once;
- cap the position list per prose bigram (for example 64) and record the skip as a reason;
- walk the source in chunks of about 4k chars with a per-chunk minimum.

Add a regression test: a 50k repetitive note with the secret at its end must come back flagged.

**Fix-now B2: ordinary large corpora never come back `clean`.** The phrase fair share is about 200k / sources, roughly 1,000 matches per source at 200 sources. Synthetic but ordinary notes (Zipf vocabulary over 20k words, no secret) give these results:

| Notes x chars | Prose | Result |
|---|---|---|
| 20 / 50 / 100 x 3000 | 20k | `clean` |
| 150 x 4000 | 20k | `incomplete` (`phrase-matches`) |
| 199 x 4900 | 60k | `incomplete` (`phrase-matches`) |

If callers treat `incomplete` like `check-failed`, a story with about 600k chars of notes is blocked on every chapter. Recommendation: count distinct phrase keys per source rather than raw positions (dedupe raw matches per key), or raise `PHRASE_MAX_MATCHES` to scale with the number of sources. Add a test that 200 ordinary notes of about 5k chars return `clean`.

## (c) Common-word filter: OWNER DECISION

The filter drops a verbatim piece unless at least one content token falls outside the top 100 public stems with a count of at least 5. Effect in scratch:
- Cases 2 ("did not want to go back there at all") and 10a still flag, because their public corpora are tiny and the filter is inert.
- With a large public corpus (about 990k chars) where "captain" and "traitor" are top-100 words, a real verbatim secret built only from those common words returns **`clean`, not `incomplete`**, with no reason recorded. This is the only path in round 3 that silently hides a real leak.

The trade: the filter removes false positives on stock phrasing in long-running stories, but in exactly those stories the main cast names and themes are top-100 public words. A secret about them ("the captain is the traitor") is the most likely kind to be hidden.

Recommendation, in order of preference:
1. **Downgrade instead of drop.** A filtered piece scores weight 1 (anchor level), so it flags only alongside a second signal. False positives on stock phrasing stay rare and real secrets do not go to `clean`.
2. Drop only short pieces: under 40 chars or under 5 content tokens. Long all-common runs are copies.
3. Ship with `COMMON_PUBLIC_WORDS_TOP = 0` (off) until the slice-5 calibration with real data.

Fix-now either way: the filter test ("drops a long match...", around matcher.test.ts lines 343-345) asserts only that there are no verbatim findings. It should also assert `status` is not `check-failed`, or it passes on an internal error. See (e).

## (d) 7a numeric secret: recommend a rule

Current results:
- the full sentence "vault code is 4471 and the date is 1203" is still caught by verbatim;
- the short form ("Vault code 4471." in prose against "The vault code is 4471." in the note) went from a phrase hit to `clean` (adv case 7a);
- digits D1 and D3-D8 are clean, and D2 ("12 guards, 40 horses and 3 wagons") is a correct verbatim hit on copied wording.

Recommended rule: **a run of 3 or more digits that does not appear in public text counts as content; 1-2 digit numbers stay non-content.** That keeps "Day 4 of 30", dice rolls, and D6 1-16 clean, and restores codes, years and sums. The risk is a public-free year or page number ("in 1203"), which still needs 2 other content stems and a non-public stem to form a phrase hit. Re-run D1 and D7 under the rule and add 7a as a test.

The alternative (digits count only beside 2 or more private-only alphabetic stems) also works but is harder to explain. If neither is wanted, accepting the miss is defensible, because the long form is still caught by verbatim. Record that in the spec as a known limit.

## (e) `expectClean` usage: PASS with one gap

`expectClean` checks status `clean`, no reasons, no findings and `incomplete === false`. It is used at every negative case: lines 78, 87, 95, 105, 111, 119, 130, 238, 304, 322, 323 and 327. The F2 truncation test correctly asserts `incomplete`. Single-tier tests use `not.toBe('check-failed')`. Gap: the common-word filter test noted under (c).

## Carried over

S9-S13 from round 2 stand unless listed here. The spec should now name the four-value status and say what callers do with `incomplete`: show "check incomplete, review manually" rather than blocking or passing.

## Spec issues (same model family as the spec author: Claude Opus)

- **S14.** The spec has no requirement that `incomplete` be rare on ordinary inputs, so B2 passes the spec as written. Add a scenario: a story with 200 notes of 5k chars and no secret returns `clean`.
- **S15.** The spec does not say whether a verbatim leak inside one large source must be found. B1 is legal under it. Add a scenario: a 50k note with repeated content and the secret at its end is flagged.
- **S16.** The common-word filter and the digit rule are not in the spec. Whichever options the owner picks under (c) and (d) should be added as requirements with scenarios.

## Ranked findings

| # | Finding | Where | Class |
|---|---|---|---|
| 1 | Common-word filter returns `clean` on a real all-common-word secret | index.ts `notGeneric` / constants `COMMON_PUBLIC_WORDS_*` | owner-decision (recommend downgrade to weight 1) |
| 2 | Same-source starvation: secret after 50k+ repetitive text gives `incomplete` with no finding | index.ts `sharedRuns` per-source share | fix-now |
| 3 | Ordinary corpora of about 600k chars give `incomplete` (`phrase-matches`) | index.ts phrase loop, `PHRASE_MAX_MATCHES` fair share | fix-now |
| 4 | Short numeric secret (7a) missed | `isContent` digit rule | owner-decision (recommend 3+ digit non-public runs count) |
| 5 | Filter test lacks a `check-failed` guard | matcher.test.ts around line 343 | fix-now (minor) |
