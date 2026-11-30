# Builder handoff: GM-content matcher round 4b, test fixes (2026-11-25)

To: Builder (Claude Sonnet subagent). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-gm-content-matcher-4b.md

## Goal

Round 4 code is acceptable, but its tests and done note fall short. The Opus review asked for changes (findings 1-3). Fix the tests and correct the done note. Change matcher code only if a corrected test exposes a real bug, and if so, explain the root cause.

## Read first

- `handoffs/2026-11-25-done-gm-content-matcher-4-review.md` (the review; findings 1-3 are your scope)
- `handoffs/2026-11-25-done-gm-content-matcher-4.md` (round 4 done note)
- `apps/web/src/lib/engine/private-content-check/` (`index.ts`, `constants.ts`, `round4.test.ts`, `matcher.test.ts`)

## Scope

1. **1M B1 case** (`round4.test.ts` ~line 16): the note is currently 1,000,090 chars, over the input cap, so the secret gets truncated away and the test passes only through `|| truncationReasons.length > 0`. Size the note to `1_000_000 - SECRET.length - 1` chars, and assert the secret is found or that `verbatim-steps` is recorded. Do not leave the loose `||` in.
2. **Make the tests catch regressions:**
   - Assert `truncationReasons` equals `[]` in the 50k B1 case.
   - Switch the B2 tests to an English-like invented corpus with common function words, one that reaches the round 3 phrase cap. Per the review, round 3 returns incomplete (phrase-matches) on that corpus and round 4 returns clean.
3. **Isolate the verbatim tier:** add B1 cases at 50k and 200k whose secret uses only public words and no new names, so the phrase and anchor tiers cannot flag it. Assert it is found.
4. **Correct round 4's done note claims** (its lines ~32 and ~40 say the secret was found at 1M) in your own done note, under a "Corrections to round 4" heading. Do not edit the round 4 note.

## Out of scope (owner decisions; leave the behaviour as is)

- Review finding 4: when a chunk overruns its step share, the whole chunk is abandoned (`index.ts:296-300`).
- Review finding 5: the 256 cap marks very long ordinary prose incomplete.
- Decisions (c) and (d).

## Rules

- Invented, deterministic content only. Never open or quote campaign folders.
- No build, database commands or model calls, no new dependencies, no `.env*` reads.
- Touch only `private-content-check/` and your done note. Another Builder is working on images and Voice Lab files; stay out of them.

## Acceptance checks

- If practical, show that each new or changed test fails against round 3 behaviour. The reviewer rebuilt a round 3 copy at the scratch path named in the review; you may rebuild one in your own scratch folder. Otherwise, explain why each test would catch a regression.
- From `apps/web`: `npx vitest run src/lib/engine/private-content-check`, `npm run typecheck`, `npm test`. Paste the real output tails.

## Return

Write the done note at the path above with: what was done, files changed, checks with real output, the corrections, anything skipped or failed, and owner questions. If blocked, write the done note saying what blocked you, then stop.
