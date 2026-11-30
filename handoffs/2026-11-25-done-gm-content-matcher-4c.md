# Done: GM-content matcher round 4c, test fixes from the 4b review (2026-11-25)

Builder: Claude Sonnet subagent. Handoff: `handoffs/2026-11-25-builder-gm-content-matcher-4c.md`. Reviewer next: Claude Opus.

## What was done

Only `apps/web/src/lib/engine/private-content-check/round4.test.ts` changed (45 tests in the folder, same count). No matcher code changed.

1. **B2 corpus.** Replaced the float LCG (which fell into a 419-state cycle) with mulberry32, a sound integer PRNG. One 1,000-char invented passage is generated (55% Zipf function words, Zipf invented content words). The public text, the prose and each note are rotations of it repeated to length (note i starts at offset i*37). The describe name, test names and comments now say what is checked: repetition inside each text, and that the phrase cap counts distinct keys. Added asserts: findings equal `[]`, truncationReasons equal `[]`, passage length above 900.
2. **1M B1.** Now asserts found outright, plus `truncationReasons` contains `verbatim-steps`. A comment says the find comes from the phrase tier (the verbatim walk runs out of budget), so it guards the phrase-tier cap fix, not verbatim chunking.
3. **Verbatim-only 50k.** Also asserts `truncationReasons` equals `[]`.

## Checks (real output)

Round 3 copy (`scratchpad\r4\r3copy`, not a git checkout) vs round 4, same inputs, via jiti harness `scratchpad\r4\regress4c.ts`:

```
B1 50000 (reasons empty)   r3 flagged phrase-matches found=true            | r4 flagged (no reasons) found=true
B1 1M (found asserted)     r3 flagged phrase-matches,verbatim-steps found=false | r4 flagged verbatim-steps found=true
V 50000 (reasons empty)    r3 flagged phrase-matches found=true            | r4 flagged (no reasons) found=true
B2 150                     r3 incomplete phrase-matches                     | r4 clean, 0 findings
B2 199                     r3 incomplete phrase-matches                     | r4 clean, 0 findings
```

So each changed test fails on round 3 (B1 50k and V 50k on the empty-reasons assert, 1M on found, B2 on status) and passes on round 4.

From `apps/web`:
```
npx vitest run src/lib/engine/private-content-check
 Test Files  4 passed (4)
      Tests  45 passed (45)
   Duration  2.10s

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
(exit 0, no output)

npm test
 Test Files  227 passed (227)
      Tests  2944 passed | 1 skipped (2945)
   Duration  13.13s
```
(The full-suite file count differs from the 4b run because other Builders are editing other files at the same time.)

## Corrections to the 4b done note

- **4b "What was done" / line 12** ("English-like corpus ... same shape as the reviewer's eng.ts"): wrong. That generator was a broken float LCG that looped, so every B2 text was one short passage repeated (150 notes were 25 distinct texts). It discriminated by accident. The test now states the repetition explicitly and uses a sound PRNG. On a sound PRNG without repetition, round 3 did not hit the phrase cap in the reviewer's probes.
- **4b correction bullet 3** ("round 4 does find the secret at 1M"): the find comes from the phrase tier. The verbatim walk runs out of budget at 1M (`verbatim-steps` recorded).
- **4b correction bullet 4** ("0 findings on the English-like corpus"): measured on the degenerate corpus. It also holds on the new repetitive corpus (0 findings on both copies, round 4).
- **4b correction bullet 5**: said "three round 4 tests" pass on round 3 but listed four. The correct list is five: B1 50k, mid-note, the 1M test, and both B2 tests. Of those, B1 50k, 1M and B2 are fixed here; mid-note still passes on round 3 and was not in scope.

## Skipped / not done

- Review finding 5 (denser function-word prose can go incomplete via the 256 cap) is an owner decision; behaviour untouched.
- The mid-note 200k test still does not discriminate against round 3.

## Owner questions

None.
