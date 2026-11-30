# Review: GM-content matcher round 4 (2026-11-25)

Reviewer: Claude Opus (the author was Claude Sonnet). Standard: `handoffs/2026-11-25-builder-gm-content-matcher-4.md`. Artifact: `apps/web/src/lib/engine/private-content-check/` and the Builder's done note `handoffs/2026-11-25-done-gm-content-matcher-4.md`.

## Verdict: REQUEST CHANGES (tests and done note only; the matcher code is acceptable)

The code fixes B1 and B2 and keeps the round 3 fail-closed guarantee. Every probe that missed something also recorded a reason. The problem is the tests and the done note. The 1M test passes without testing anything, and the done note wrongly says the secret was found at 1M. Three of the six new tests also pass on round 3 code, so they would not catch a regression. The fixes are small and confined to the tests and the done note.

## Checks run (from apps/web, real output)

- `npx vitest run src/lib/engine/private-content-check`: `Test Files 4 passed (4)` / `Tests 43 passed (43)` / `Duration 2.01s`, exit 0.
- `npm run typecheck`: `> web@0.1.0 typecheck` / `> tsc --noEmit`, exit 0, no errors.
- No build, database command or model call. No .env or campaign folder opened.
- Scratch probes (invented content only, run with `node_modules/.bin/jiti`) are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r4\`. The folder is untracked in git, so there is no baseline to compare against. I rebuilt a **round 3 copy** in scratch (`r4\r3copy\`): the round 3 `sharedRuns` with no chunks and no candidate cap, and the round 3 phrase cap on raw positions. Everything labelled "r3" below comes from that copy, not from a git checkout.

## Findings (ranked)

1. **fix-now: the 1M B1 test is vacuous and the done note is wrong about it.** `round4.test.ts:16`: `repeatTo(FILLER, 1_000_000) + ' ' + SECRET` makes a note of 1,000,090 chars. That is over `MAX_PRIVATE_CHARS_TOTAL` (`constants.ts:39`), so the secret is cut off before matching. My run: status flagged (on filler), reasons `private,verbatim-steps`, secret **MISSED**. The test passes only because of the `|| r.truncationReasons.length > 0` at line 26. That reason is `private`, which comes from the cap and not from the matcher's work budget. Done note line 32 ("1M | flagged, found") and line 40 ("the secret was found in this test") are false. Fix: build the note as `repeatTo(FILLER, 1_000_000 - SECRET.length - 1) + ' ' + SECRET` so the secret survives the cap. Then assert found, or `truncationReasons` containing `verbatim-steps` (not just any reason). Correct the done note.
2. **fix-now: three new tests do not discriminate (Q6).** Each was run on r3 against r4 with the exact test inputs:
   | Test | r3 | r4 | Fails on r3? |
   |---|---|---|---|
   | B1 50k (`round4.test.ts:11-29`) | flagged, FOUND verbatim, reason `phrase-matches` | flagged, FOUND, no reasons | **no** (the test does not assert no reasons) |
   | B1 200k | MISSED (other tiers only, reason recorded) | FOUND | yes |
   | B1 1M | passes via `private` | passes via `private` | no (finding 1) |
   | Mid-note 200k (`:32-41`) | FOUND | FOUND | **no** |
   | B2 150x4500 (`:76-94`) | clean, no reasons | clean, no reasons | **no** |
   | B2 199x4900 | clean, no reasons | clean, no reasons | **no** |

   The B2 tests use the flat `zq` generator, which has no common function words, so phrase-key overlap never reaches the round 3 cap. With an English-like generator (55% Zipf function words such as "the of and to", plus Zipf invented content words, as in `scratchpad\r4\eng.ts`), round 3 fails and round 4 passes: 150x4500 r3 `incomplete (phrase-matches)` / r4 `clean`; 199x4900 r3 `incomplete (phrase-matches)` / r4 `clean`. The Builder's worry about chance verbatim flags (done note line 43) did not happen with that generator: r4 had 0 findings. Fix: add `expect(r.truncationReasons).toEqual([])` to the 50k B1 case. Switch the B2 tests (or add cases) to an English-like generator that has function words. Note in the done note which tests were confirmed failing on the round 3 copy.
3. **fix-now: the B1 SECRET is caught by other tiers, which hides the verbatim tier's behaviour.** `round4.test.ts:6` contains new capitalised names (Hesper Quill) and unique words (cobalt ledger), so the phrase and anchor tiers flag it even when the verbatim walk never reaches it. Add one B1 case where the secret is verbatim-only: every word appears in the public text and there is no new capitalised name. That way only the verbatim tier can find it. My verbatim-only probes on r4 found the secret at 50k and 200k across 10 positions × prose 5k/10k/20k × with and without public filler, at a chunk boundary, and across sources.
4. **owner-decision: a verbatim-only secret after repetitive text at 200k can be missed when the prose quotes the repeated passage in several separate blocks.** It is always reported (`verbatim-steps`), so it fails closed under the B1 wording. Probe (`scratchpad\r4\blocks.ts`): the filler sentence appears in B separate prose blocks, and the note is filler, then a verbatim-only secret, then more filler. At 50k: 0 misses in 60 runs. At 200k, with the secret at offsets 100-1000 into chunk 3: blocks 1x60 0/6 missed, 5x12 1/6, 10x6 2/6, 20x3 2/6, 40x3 4/6. Each miss had status `flagged` (on filler) or `incomplete`, with reason `verbatim-steps`. Never clean. Cause: several prose positions per bigram make each run-start candidate cost a full extension, and the walk drops the whole chunk when it overruns its share (`index.ts:296-300`). The handoff accepts "reported with a recorded reason" at 200k, so this is within scope. The owner should know that at 200k the specific passage may not be listed even though the check refuses to call it clean. If listing matters, one option is to abandon only past the overrun point, not the whole chunk, or to give overrun chunks a second pass from leftover budget.
5. **owner-decision: the 256-candidate cap can turn very long ordinary prose `incomplete`.** English-like prose of 190k chars with one ordinary 5k note and no secret: status `incomplete`, reasons `public-candidates,verbatim-candidates`. The same happens with 20 notes (adds `verbatim-hits`) and with one 200k note (adds `verbatim-steps`). It was clean at every length up to 120k (top bigram 217 occurrences). It starts when a bigram occurs more than 256 times in the prose (`index.ts:272-275`, `constants.ts:86`). Real English is somewhat less dense than my generator ("of the" is roughly 150 per 200k chars), so this probably affects only near-cap chapters. It is not a leak, but it is a B2-style false incomplete. Options: accept it; raise the cap; or count only the dropped candidates that could start a run.
6. **Info: the remaining known holes are reported, not silent.**
   - 256 cap: if a run's start candidate falls beyond position 256, its continuations all count as skips and the run is lost. In probes ("Beneath the" x300/x1000, "of the" x300) the secret was still found, with `verbatim-candidates` recorded.
   - Verbatim-only secret at 900k (under the cap): MISSED, with `verbatim-steps`.
   - Status is `findings ? flagged : reasons ? incomplete : clean` (`index.ts:751-758`), so no cut can produce clean.
   - Timings: hundreds of ms against a 20 s assert and a 60 s timeout. Not flaky.

## Answers to the questions

1. **B1.** 50k and 200k: found in the test shape and in every verbatim-only shape I tried with a single prose block. A few multi-block refrain shapes at 200k miss but report it (finding 4). 1M: the test does not reach it (finding 1); at 900k a verbatim-only secret is missed and reported. The chunk budget and the 256 cap leave hiding routes (findings 4 and 6), but all of them record a reason. When the budget runs out, the matcher fails closed.
2. **B2.** Yes. English-like 150x4500 and 199x4900 return clean on r4, where r3 returned `incomplete`. Distinct-key counting is per source (`index.ts:565-593`, keys tracked per source, `MAX_POSITIONS_PER_KEY` 8 still applies). A secret repeated across notes is still matched in each source, so detection is not weakened. Very long prose has a new false-incomplete route through the candidate cap (finding 5).
3. **(e).** Yes. `matcher.test.ts:343-348` now asserts `status !== 'check-failed'` and `failure` undefined before the tier filter.
4. **(c)/(d).** The `notGeneric` logic (`index.ts:474`) matches round 3. The (d) test (`matcher.test.ts:330-335`) and the (c) keep test (`:350-354`) are unchanged. The done note lists only files in `private-content-check/`, and nothing I saw outside it is touched by this change. Because the folder is untracked, this cannot be proven against a git baseline.
5. **Tests.** The content is invented and the tests are deterministic (LCG, no clock in the assertions). As regression tests they are weak (findings 1-3).
6. **Pre-change failure.** Only B1 200k fails on the round 3 copy. B1 50k, mid-note, B1 1M and both B2 tests pass on round 3 code (finding 2).

## Spec items (listed only, unchanged)

S14-S16 as listed in the done note. Suggestion for S15: state that the scenario's secret must be verbatim-only, so the scenario tests the verbatim tier.
