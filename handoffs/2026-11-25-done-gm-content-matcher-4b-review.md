# Review: GM-content matcher round 4b, test fixes (2026-11-25)

Reviewer: Claude Opus (the author was a Claude Sonnet subagent). Standard: `handoffs/2026-11-25-builder-gm-content-matcher-4b.md` and findings 1-3 of `handoffs/2026-11-25-done-gm-content-matcher-4-review.md`. Artifact: `apps/web/src/lib/engine/private-content-check/round4.test.ts` and `handoffs/2026-11-25-done-gm-content-matcher-4b.md`.

## Verdict: REQUEST CHANGES (tests and done note only; small)

Findings 1 and 3 hold as fixed. Finding 2 holds only on paper. The B2 tests fail on round 3 and pass on round 4, as claimed, but the reason is not the one the comment and the done note give. The "English-like" generator is a broken PRNG that falls into a 419-step cycle. Each B2 "corpus" is therefore one short passage repeated over and over, and 150 notes collapse to 25 distinct texts. The test still guards something real, but by accident: change the PRNG and it stops discriminating. The Builder saw this with `Math.imul` and kept the bug on purpose instead of naming it. The other fixes are one-liners.

## Checks run (from apps/web, real output)

- `npx vitest run src/lib/engine/private-content-check`: `Test Files 4 passed (4)` / `Tests 45 passed (45)` / `Duration 2.19s`, exit 0.
- `npm run typecheck`: `> web@0.1.0 typecheck` / `> tsc --noEmit`, exit 0, no errors.
- No source edits, no build, no database command, no model call, no .env read, no campaign folder opened.
- I reran the Builder's round 3 vs round 4 harness (`scratchpad\r4\regress4b.ts`, against the earlier reviewer's `scratchpad\r4\r3copy\`). The output matches the done note table line for line.
- My own probes are in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r4b\` (`cyc.js`, `b2good.ts`, `b2dup.ts`, `b2loop.ts`, `tiers.ts`, `vtiers.ts`). All content is invented.

## Findings (ranked)

1. **fix-now: the B2 corpus is a degenerate cycle, not English-like text, so the test discriminates by accident.** `round4.test.ts:84-88`: `x = (x * 1103515245 + 12345) >>> 0` is computed in floating point. The product goes past 2^53, so the low bits are lost. From seed 4242 the low three bits are 0 after the first draw, and the stream enters a **419-state cycle after 13,402 draws** (`cyc.js`). Results (`b2good.ts`):
   - With the test's generator, the 150 notes contain only **25 distinct texts**, and the 199 notes only **20**. Prose, public text and notes are all the same looped passage. r3: `incomplete (phrase-matches)`; r4: `clean`.
   - With the same Zipf shape on a proper PRNG (mulberry32) at 55%, 70% and 80% function words: r3 is **clean** in every case. Round 3 never hits the phrase cap on real English-like text.
   - Duplicate notes alone (25 or 10 distinct notes, repeated, on mulberry32) do not trip r3 either (`b2dup.ts`). The trigger is repetition inside each text. Round 3 counted every position of a key repeated within the note against the cap; round 4 counts distinct keys.

   So the test guards the round 4 distinct-key change, which is worth guarding. But the comment at `:80-83` ("English-like ... as in real English (this is what reaches the round 3 phrase cap)") and the done note's line 12 are wrong. The `:87` comment ("lumpy stream this test relies on") hides the bug instead of naming it. Anyone who fixes the PRNG silently loses the regression guard.

   **Fix:** make the repetition explicit and the PRNG sound. This recipe was verified on both copies (`b2loop.ts`): generate one invented English-like passage of about 1k or 3k chars with a proper PRNG, then build public text, prose and each note as rotations of it repeated to length (note i starts at offset i*37). Result: 150x4500 and 199x4900 give r3 `incomplete (phrase-matches)` and r4 `clean`, 0 findings. Name the test for what it checks, for example "repetitive shared passages: phrase cap counts distinct keys". Optionally keep a sound-PRNG English-like case that asserts clean (it passes on both copies, so it only guards against false positives).

   Note for the Manager: the earlier review's B2 evidence (`scratchpad\r4\eng.ts:4`, finding 2 and answer 2 of the round 4 review) used the same broken LCG. Its claim that "round 3 fails on English-like corpora" is not supported. Round 4's B2 fix still holds for repetitive notes.

2. **fix-now (one line): the 1M B1 case should assert `found` outright.** `round4.test.ts:34-37`. Q3: yes. The result is deterministic, round 4 finds the secret, and r3 misses it. As written, the test passes on round 3, which the done note admits at line 36. The 200k case (`:32-33`) already asserts `found` under the same spec latitude, so this is consistent. One caveat to record in a comment: at 1M the secret is found by the **phrase** tier, not the verbatim tier (`tiers.ts`: `phrase:"Beneath the lantern vault Hesper Quill ..."`, reasons `verbatim-steps`). The verbatim walk still runs out of budget. So the 1M assertion guards the phrase-tier cap fix, not the verbatim chunking. The 50k and 200k finds are verbatim.

3. **fix-now (one line): the verbatim-only 50k case does not discriminate.** `round4.test.ts:50-61`. r3 finds it too, with reason `phrase-matches`, so only the 200k case fails on r3. Adding `if (privateChars === 50_000) expect(r.truncationReasons).toEqual([]);` makes it fail on r3, as for B1 50k at `:31`. Verified: r4 50k reasons are empty.

4. **fix-now (done note): small inaccuracies in "Corrections to round 4" and "What was done".**
   - Correction bullet 3 (`done-4b:64`): "round 4 does find the secret at 1M" is true, but the find comes from the phrase tier. Without that detail it overstates what the verbatim tier achieves (see finding 2).
   - Correction bullet 5 (`done-4b:66`): it says "Three round 4 tests" and then lists four (B1 50k, mid-note, both B2). It also omits 1M, which passed on round 3 too.
   - Bullet 4 (`done-4b:65`): "0 findings on the English-like corpus" was measured on the degenerate corpus. It also holds on a sound PRNG at 55% (0 findings), so the conclusion survives; the evidence did not support it.
   - `done-4b:12`: "English-like corpus ... Same shape as the reviewer's eng.ts" is misleading for the reason in finding 1.

   Bullets 1 and 2 are accurate: the round 4 note's lines 32 and 40 were false, the 1,000,090-char note lost the secret to the input cap, and the test passed through the `private` reason.

5. **owner-decision (information, extends round 4 review finding 5): denser function-word prose can go `incomplete` on round 4.** With mulberry32 at 80% function words, 199x4900 with 60k prose: r4 `incomplete (verbatim-candidates, verbatim-steps)`, r3 clean (`b2good.ts`). This is the same 256-candidate-cap route as the earlier finding 5, reached at a smaller prose size. It fails closed and leaks nothing. 80% is denser than normal English, so this is a data point for the owner's decision on finding 5, not a new defect.

## Answers to the questions

1. **Findings 1-3.**
   - Finding 1: fixed. The note is exactly 1,000,000 chars (`:14-16`, asserted), the loose `||` is gone, and the check is now `verbatim-steps`, not any reason.
   - Finding 2: B1 50k is fixed (`:31`). B2 discriminates only through the PRNG bug (finding 1).
   - Finding 3: fixed. `VSECRET` (`:44`) has every word stemmed in `VPUBLIC` and no new capital, so `MIN_NONPUBLIC_STEMS = 1` blocks the phrase tier and anchors are excluded. Confirmed empirically: r3 misses it at 200k, and r4's finds at 50k and 200k are tier `verbatim`.
2. **Tests.** All content is invented and every test is deterministic. The float LCG is deterministic under IEEE 754, but degenerate. Regression power by test:
   - B1 50k and B1 200k: catch regressions.
   - B1 1M: does not (finding 2).
   - Verbatim-only 50k: does not (finding 3).
   - Verbatim-only 200k: catches regressions.
   - Mid-note: does not, and was out of scope.
   - B2: catches regressions only by accident (finding 1).
3. **1M found.** Yes, assert found outright. It is fix-now, one line, and the comment should note that the phrase tier finds it.
4. **Corrections section.** Bullets 1 and 2 are accurate. Bullets 3-5 have the gaps in finding 4.
