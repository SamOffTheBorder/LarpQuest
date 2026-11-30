# Done: GM-content matcher round 4b, test fixes (2026-11-25)

Builder: Claude Sonnet subagent. Handoff: `handoffs/2026-11-25-builder-gm-content-matcher-4b.md`. Reviewer next: Claude Opus.

## What was done

Only `apps/web/src/lib/engine/private-content-check/round4.test.ts` changed. No matcher code changed, because no corrected test exposed a bug.

1. **1M B1 case**: the note is now `repeatTo(FILLER, 1_000_000 - SECRET.length - 1) + ' ' + SECRET`, asserted to be exactly 1,000,000 chars, so the secret survives the input cap. The loose `|| truncationReasons.length > 0` is gone. The test asserts the secret is found, or that `truncationReasons` includes `verbatim-steps`. In my run on round 4 the secret was found, with reason `verbatim-steps` recorded.
2. **Discriminating tests**:
   - The 50k B1 case now also asserts `truncationReasons` equals `[]`.
   - The B2 tests (150x4500 with 20k prose, 199x4900 with 60k prose) use an English-like invented corpus: 55% Zipf-weighted function words ("the of and to ..."), Zipf-weighted invented content words (`ka<n>ro`), sentences of 8-19 words, one shared deterministic stream per test. Same shape as the reviewer's `eng.ts`. The generator keeps the float multiply (`x * 1103515245 + 12345`) on purpose. With `Math.imul` (a cleaner LCG) round 3 also returned clean, so the test would not have discriminated.
3. **Verbatim-only B1 cases** at 50k and 200k: the secret is `ferry crews coiled lantern ropes beneath harbor bells until dusk fell`. Every word appears in the public text, scattered across sentences and never in this order, and there is no capitalised name. Both are asserted found. Round 4 finds them: at 50k with no reasons, at 200k with `verbatim-steps` recorded.

## Files changed

- `apps/web/src/lib/engine/private-content-check/round4.test.ts` (now 8 tests: 3 B1, 2 verbatim-only B1, 1 mid-note, 2 B2; 45 tests in the folder, was 43)
- `handoffs/2026-11-25-done-gm-content-matcher-4b.md` (this note)

## Checks (real output)

Round 3 comparison used the reviewer's round 3 copy (`scratchpad\r4\r3copy\`, not a git checkout) with a jiti harness (`scratchpad\r4\regress4b.ts`) that duplicates the test inputs:

```
B1 50000   r3 flagged phrase-matches              found=true     | r4 flagged (no reasons)  found=true
B1 200000  r3 flagged phrase-matches,verbatim-steps found=false  | r4 flagged verbatim-steps found=true
B1 1000000 r3 flagged phrase-matches,verbatim-steps found=false  | r4 flagged verbatim-steps found=true
V  50000   r3 flagged phrase-matches found=true                   | r4 flagged (no reasons)  found=true
V  200000  r3 flagged phrase-matches,verbatim-steps found=false   | r4 flagged verbatim-steps found=true
B2 150     r3 incomplete phrase-matches           | r4 clean
B2 199     r3 incomplete phrase-matches           | r4 clean
```

Which tests fail on the round 3 copy:
- B1 50k: fails on the `truncationReasons` equals `[]` assertion (r3 records `phrase-matches`).
- B1 200k and 1M: fail on found (1M also fails the found-or-reason check only if the reason were absent; r3 does record `verbatim-steps`, so the 1M test's real discriminator is "found", which the test allows to be waived by the reason. The 1M test is therefore a weaker guard: it fails on round 3 only if `verbatim-steps` were missing. It does not fail on round 3 as written).
- Verbatim-only 50k: does not fail on round 3 by found (r3 found it, flagged with `phrase-matches`); the test asserts found only. Verbatim-only 200k: fails on r3.
- B2 150 and 199: fail on r3 (`incomplete`, so `status` is not `clean`).
- Mid-note 200k: unchanged, still passes on r3 (not in the handoff's scope).

From `apps/web`:

```
npx vitest run src/lib/engine/private-content-check
 Test Files  4 passed (4)
      Tests  45 passed (45)
   Duration  2.64s

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
(exit 0, no output)

npm test
 Test Files  222 passed (222)
      Tests  2917 passed | 1 skipped (2918)
   Duration  12.03s
```

## Corrections to round 4

- Round 4 done note line ~32 ("1M | flagged, found") is wrong. Its 1M note was 1,000,090 chars, over `MAX_PRIVATE_CHARS_TOTAL`, so the secret was cut off and the secret was missed. The test passed only through the `|| truncationReasons.length > 0` clause, and that reason came from the input cap.
- Line ~40 ("the secret was found in this test") is wrong for the same reason.
- With the note correctly sized to 1,000,000 chars, round 4 does find the secret at 1M (reason `verbatim-steps` recorded).
- Line ~43 (worry about chance verbatim flags in B2) did not materialise on the English-like corpus: 0 findings.
- Three round 4 tests passed on round 3 code (B1 50k, mid-note, both B2). B1 50k and B2 are fixed here; mid-note remains non-discriminating and the handoff did not scope it.

## Skipped / not done

- Matcher code untouched. Review findings 4 and 5 and decisions (c), (d) left as is (owner decisions).
- The mid-note 200k test still passes on round 3 code. Not asked to change it.
- The 1M B1 test accepts "found or `verbatim-steps` recorded", per the handoff; it does not by itself fail on round 3.

## Owner questions

None.
