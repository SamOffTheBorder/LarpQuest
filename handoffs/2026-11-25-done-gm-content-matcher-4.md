# Done: GM-content matcher round 4 (2026-11-25)

Builder: Claude Sonnet. Handoff: `handoffs/2026-11-25-builder-gm-content-matcher-4.md`. Review: a different model (Opus), not yet done.

## What changed

- **B1 (same-source starvation).** `sharedRuns` in `index.ts` now walks a source in chunks of 1024 tokens. Each chunk gets an even share of what is left of the source budget (minimum 2,000 steps). A chunk that overruns is abandoned and the walk continues at the next chunk, so repetitive text early in a note no longer uses up the budget for its end. Prose positions tried per source bigram are capped at 256; hitting the cap records a reason. New reasons: `verbatim-candidates`, `public-candidates` (plus the existing `verbatim-steps`, `public-steps`).
- **B2 (ordinary corpora `incomplete`).** The phrase-match cap now counts distinct matching keys per source, not raw positions. `phrase-matches` is recorded only when a further distinct key exists beyond the cap. Positions per key are still capped at 8, so work stays bounded.
- **(e).** The common-word filter test now also asserts `status !== 'check-failed'` and no `failure`.
- Round 3 guarantees kept: any cut or cap adds a reason, so no `clean` after truncation. Fairness across sources is unchanged. Time stays bounded (see timings). Nothing imports the matcher.

## Files

- `apps/web/src/lib/engine/private-content-check/index.ts` (sharedRuns, phrase loop, reasons)
- `apps/web/src/lib/engine/private-content-check/constants.ts` (new: `T1_CHUNK_TOKENS` 1024, `T1_MIN_STEPS_PER_CHUNK` 2000, `T1_MAX_CANDIDATES_PER_BIGRAM` 256)
- `apps/web/src/lib/engine/private-content-check/matcher.test.ts` (filter test guard)
- `apps/web/src/lib/engine/private-content-check/round4.test.ts` (new, invented content only)

## Checks (from apps/web, real output)

- `npx vitest run src/lib/engine/private-content-check`: 4 files, 43 tests passed.
- `npm test`: 221 files passed, 2905 tests passed, 1 skipped (2906). No failures anywhere.
- `npm run typecheck`: `tsc --noEmit`, exit 0, no output.
- No build, database command, or model call run.

Timings (round4.test.ts and perf.test.ts console output):

| Case | Result | Time |
|---|---|---|
| B1: 50k private note, secret last, 5k repetitive prose | flagged, found, no reasons | 51 ms |
| B1: 200k | flagged, found, reason `verbatim-steps` | 136 ms |
| B1: 1M | flagged, found, reasons `private`, `verbatim-steps` | 466 ms |
| B1: secret mid-note in 200k | found | 126 ms |
| B2: 150 notes x 4,500, 20k prose, no secret | `clean`, no reasons | 303 ms |
| B2: 199 notes x 4,900, 60k prose, no secret | `clean`, no reasons | 448 ms |
| perf: hostile repetitive 50k x 1M / 200k x 1M | `incomplete` (reasons recorded) | 361 / 412 ms |

## Disclosures

- B1 at 1M chars: the secret was found in this test, but the 1M-char cap and the step budget both still fire (reasons recorded). Detection of a secret after a repetitive stretch is not guaranteed at that size, only reported. The hostile perf cases (repetitive prose and note and public) remain `incomplete`, as intended.
- The 256-position cap per bigram can miss a true copy when prose repeats one bigram more than 256 times; this is recorded as `verbatim-candidates`.
- I did not run the new tests against the round 3 code, so "fails before the fix" rests on the reviewer's reproduction table, not my own run.
- B2 test corpus: my first generator (log-uniform words) produced real chance verbatim matches among very common invented words and was flagged. I switched to a flatter generator (index = 20000 x u^2). The B2 tests therefore pass for an ordinary vocabulary spread, not for any corpus. Seeds and generator are in round4.test.ts.
- Another agent was editing other files at the same time; I touched only `private-content-check/`.

## Spec edits to list only (not made)

- S14: add scenario, 200 notes of 5k chars with no secret returns `clean`.
- S15: add scenario, a 50k note with repeated content and the secret at its end is flagged.
- S16: add the common-word filter and digit rule as requirements once the owner decides (c) and (d). Also the four-value status and the caller's handling of `incomplete`.

## Not changed (owner decisions)

(c) common-word filter behaviour and (d) short numeric secrets, untouched.

## Open questions

None blocking. Owner still needs to decide (c) and (d).
