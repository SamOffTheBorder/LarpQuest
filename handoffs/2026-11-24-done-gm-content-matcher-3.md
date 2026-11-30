# Done: gm-only-content-flag slice 1, round 3 (matcher)

Author: Builder (Claude Sonnet). Code: `apps/web/src/lib/engine/private-content-check/`. No spec edits, no git changes.

## Correction to the round 2 note

The round 2 note said the 50k x 1M hostile run was `clean`. That line was wrong. That run was `flagged` with 1 finding (and truncated). The old note is untouched.

## Fixes and root causes

- (a) Truncated run reported clean. Root cause: `status` was derived only from `findings.length`, ignoring `truncationReasons`. Fix: new status `incomplete` and field `incomplete: boolean`. `clean` = fully checked, nothing found. Cut short with findings = `flagged` + `incomplete: true`. Cut short without findings = `incomplete`. Doc comment on `GmOnlyMatcherResult` says callers must treat `incomplete` like `check-failed`.
- (b) Later sources starved. Root cause: (1) `steps++` was charged before the not-a-run-start skip, so skips burned the budget; (2) the verbatim, public-cover and phrase loops did `break` once the shared total was spent, so one repetitive source starved every later one. Fix: skip guard first; `fairShare(remaining, left, min, cap)` gives each source or public text an even share of what is left, never below a minimum (`T1_MIN_STEPS_PER_SOURCE`, `PUBLIC_MIN_STEPS_PER_TEXT`, `PHRASE_MIN_MATCHES_PER_SOURCE`), in all three loops; no loop breaks on the total any more.
- (c) Common-word verbatim matches (manager decision, reversible). A verbatim piece whose content words are all among the top `COMMON_PUBLIC_WORDS_TOP` (100) public stems is dropped. A stem only counts as common if seen at least `COMMON_PUBLIC_WORD_MIN_COUNT` (5) times in public text. Without the minimum a tiny public corpus makes every word "top-N" and would drop real secrets like "the captain is the traitor". Set `COMMON_PUBLIC_WORDS_TOP = 0` to switch it off. Applies to the verbatim tier only.
- (d) Digits counted as content. Root cause: digit runs were non-stop tokens, so "Day 4 of 30" met the content minimums. Fix: `Token.digit`; `isContent = !stop && !digit` used for the verbatim minimum, `phraseKey`, `MIN_CONTENT_STEMS` and non-public stems. Digits remain tokens, so a number inside a matching phrase is still part of the match.
- (e) Negative tests could pass on a failed or cut-short run. Fix: `expectClean(r)` asserts status `clean`, no truncation reasons, no findings, `incomplete === false`; used in every negative test that asserts no findings overall. Tests that check only one tier use `not.toBe('check-failed')` instead.

## Deviations from the spec (extended table)

Earlier rounds' rows stand. New in round 3:

| Code | Spec | Note |
|---|---|---|
| Status `incomplete` and field `incomplete` | spec has clean / flagged / check-failed | needed for (a); spec round |
| Fair-share budgets with per-source minimums | spec has flat totals | spec round |
| Non-run-start candidates charged 1 step per 16 (`T1_SKIP_STEP_DIVISOR`), not zero | spec silent | zero charge is unbounded on repetitive text (about prose tokens x source tokens) |
| Digits are tokens but not content | spec counts tokens | spec round |
| Common-word filter with min-count rule | not in spec | reversible via constant |

Review items S9 to S13 are left for the spec round.

## Measurements

Hostile inputs (perf test, public text 100k):

| Input | Time | Status | Reasons |
|---|---|---|---|
| 50k prose x 1M private | 309 ms | incomplete | public-steps, verbatim-steps |
| 200k prose x 1M private | 291 ms | incomplete | public-steps, verbatim-steps |

(An earlier ad-hoc run of the same shapes gave 237 ms and 264 ms, flagged; the perf-test numbers above are the ones in the test.) Both are bounded and neither is `clean`.

Public song in N GM lyric notes, secret note last (fixed: was missed before):

| Lyric notes | Time | Result |
|---|---|---|
| 1 | 109 ms | flagged, secret found (verbatim), verbatim-steps |
| 4 | 155 ms | flagged, secret found |
| 12 | 267 ms | flagged, secret found |

Reviewer adversarial table (`r2/adv.ts`):
- Case 2 (common-word span) and 10a (benign vs generic private) are unchanged: still flagged. Its public corpus is tiny, so the min-count rule keeps the filter inert there. The filter is shown only by the new unit test, which fails with `COMMON_PUBLIC_WORDS_TOP = 0` and passes at 100.
- Case 7a (number secret, "vault code is 4471 and the date is 1203") regressed from phrase hit to `clean`: with digits not counting, it has only 2 content stems ("vault", "code"). Accepted side effect of (d); the owner may want a different rule for short numeric secrets.
- Reviewer case F and the repetitive PERF case are now `incomplete` (a cap fired) instead of `clean`, as intended.

## Checks

From `apps/web`:

```
npx vitest run
 Test Files  219 passed (219)
      Tests  2890 passed | 1 skipped (2891)
npm run typecheck   (tsc --noEmit, exit 0, no output)
```

Matcher folder alone: 3 files, 37 tests passed. New tests: `incomplete` never clean, song case (12 notes, secret last), D3/D4/D6 negatives, secret number inside a matching phrase positive, common-word filter both sides. `perf.test.ts` now also asserts hostile runs are never `clean`.

## Open questions for the owner

- Accept the 7a regression (short numeric secrets no longer flag via the phrase tier), or add a numeric-aware rule?
- Keep the common-word filter at top 100 / min count 5, or switch it off?
