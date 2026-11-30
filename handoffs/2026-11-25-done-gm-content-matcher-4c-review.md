# Review: GM-content matcher round 4c, test fixes (2026-11-25)

Reviewer: Claude Opus subagent. Reviewed: `handoffs/2026-11-25-builder-gm-content-matcher-4c.md`, `handoffs/2026-11-25-done-gm-content-matcher-4c.md`, `apps/web/src/lib/engine/private-content-check/round4.test.ts`. Author was Claude Sonnet, so the reviewer is a different model. No source edits made.

## Verdict

**APPROVE.** 4b findings 1-4 are fixed. Each changed test fails on the round 3 copy and passes on round 4. The B2 corpus is sound and its comments are accurate. One check fails, and the failure is not in this change: `npm run typecheck` exits 1, and all 16 errors are in `src/lib/ai/agy-image-bridge.test.ts`, which another Builder is editing at the same time. The done note's "typecheck exit 0" was true when the Builder ran it but is not true now.

## Checks (real output, from `apps/web`)

```
npx vitest run src/lib/engine/private-content-check
 Test Files  4 passed (4)
      Tests  45 passed (45)
   Duration  2.28s

npx tsc --noEmit            EXIT=1, 16 errors, all in one file:
  16 src/lib/ai/agy-image-bridge.test.ts
  e.g. src/lib/ai/agy-image-bridge.test.ts(134,20): error TS1005: ',' expected.
       src/lib/ai/agy-image-bridge.test.ts(267,1): error TS1128: Declaration or statement expected.
  (git: that file is " M", another lane's work; private-content-check has no errors)
```

Independent discrimination run: I copied the real `round4.test.ts` to scratch twice, changed only the import (one copy to `scratchpad\r4\r3copy\index.ts`, one to the round 4 matcher), and ran both with vitest.

| Test | Round 3 copy | Round 4 |
|---|---|---|
| B1 50k | FAIL: reasons `['phrase-matches']`, expected `[]` | pass |
| B1 200k | FAIL: found false | pass |
| B1 1M | FAIL: found false | pass |
| Verbatim-only 50k | FAIL: reasons `['phrase-matches']`, expected `[]` | pass |
| Verbatim-only 200k | FAIL: found false | pass |
| Mid-note 200k | pass (does not discriminate) | pass |
| B2 150 notes | FAIL: `incomplete`, expected `clean` | pass |
| B2 199 notes | FAIL: `incomplete`, expected `clean` | pass |

Overall: round 3 fails 7 of 8 and round 4 passes 8 of 8. The Builder's harness reported the same results.

## The four checks you asked for

1. **Fixes confirmed.**
   - 4b-1 (B2 corpus): fixed, see the table and point 2.
   - 4b-2 (1M): now asserts found and `toContain('verbatim-steps')` (`round4.test.ts:37-38`). It fails on round 3 because found is false.
   - 4b-3 (V50k): now asserts reasons `[]` (`:63`). It fails on round 3 because of `phrase-matches`.
   - 4b-4 (done note): mostly corrected. One wording nit is listed below.
2. **B2 corpus: sound, no cycling.**
   - mulberry32 (`:90-96`) is a standard integer PRNG. A 1,000-char passage needs only a few hundred draws, far from any repeat. In my sanity run of 2M draws there was no short cycle; the duplicate outputs were at the expected birthday-level rate.
   - The state is reset per test (`:123`), so both tests use the same passage and are deterministic.
   - The test asserts the passage length is above 900 (`:125`).
   - Round 3's per-position cap counting, which the comment describes, is confirmed in `r3copy/index.ts:551-565`.
3. **Comments and names: accurate.**
   - The describe name (`:82`) and the comment block (`:83-89`) correctly say the test checks repetition inside each text and distinct-key counting, not English.
   - The 1M comment (`:35-36`) correctly attributes the find to the phrase tier. I confirmed this with tier probes in 4b.
4. **"Five tests pass on round 3" correction: correct.** The original round 4 tests that passed on round 3 were B1 50k, the 1M test, mid-note and both B2 tests.

## Findings (ranked)

1. **Typecheck currently fails, outside this change.** `src/lib/ai/agy-image-bridge.test.ts:134,267` has 16 syntax errors. The file belongs to another lane. **owner-decision** (Manager routes it to that lane). It does not block this approval, but the tree is not green until it is fixed.
2. **Done note wording.** `done-gm-content-matcher-4c.md:51` says B1 50k is "fixed here". It was fixed in 4b; 4c fixed 1M and B2. Also, the V50k test only stopped discriminating in 4b and was fixed in 4c, so it belongs to neither list. Info only. **fix-now (optional, done-note text only).**
3. **`rotated()` is not a pure rotation** (`round4.test.ts:113-116`). Each unit is the suffix plus the full passage, so it is longer than the passage and not periodic in the passage length. This is harmless: the texts still repeat and differ by offset. The name slightly overstates what it does. Info only. **fix-now (optional).**
4. **Mid-note 200k still passes on round 3** (`round4.test.ts:67-76`). It was out of scope and is disclosed in the done note. **owner-decision** (keep it as a regression guard, or make it discriminate in a later round).
5. **4b finding 5 still open:** text with about 80% function words gives `incomplete` on round 4 because of the 256-candidate cap. This is unchanged and correctly left as an **owner-decision**.
