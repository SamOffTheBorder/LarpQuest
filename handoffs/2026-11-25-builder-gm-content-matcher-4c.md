# Builder handoff: GM-content matcher round 4c, test fixes from the 4b review (2026-11-25)

To: Builder (Claude Sonnet, the 4b Builder). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-gm-content-matcher-4c.md

## Read first

- `handoffs/2026-11-25-done-gm-content-matcher-4b-review.md` (findings 1-4 are your scope; finding 5 is an owner decision, leave it alone)
- The reviewer's probe scripts: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r4b\` (especially `b2good.ts` and `cyc.js`)

## Scope (tests and done note only; `round4.test.ts`)

1. **B2 corpus:** the random generator at `round4.test.ts:84-88` loses precision and falls into a loop, which is the only reason round 3 fails. Replace it with a sound integer PRNG (for example mulberry32), build each note from one invented passage that is rotated and repeated to length (as in the reviewer's `b2good.ts`), and fix the comments and test names at about lines 80-88 so they say what the test really checks: repetition inside a note. It must still be incomplete on round 3 and clean on round 4 with 0 findings.
2. **1M B1:** assert found outright, and add a comment that the find comes from the phrase tier, because the verbatim walk runs out of budget there.
3. **Verbatim-only 50k:** also assert that `truncationReasons` equals `[]`.
4. **Done note:** write a new done note that corrects the 4b note:
   - 4b correction bullet 3: say the 1M find comes from the phrase tier.
   - 4b bullet 5: fix the test count, which said three and listed four, and include the 1M test.
   - 4b line 12: correct its "English-like" description.

## Rules

- Same rules as round 4b: invented, deterministic content only; touch only `private-content-check/` tests and your done note; no matcher code change unless a test exposes a real bug, and then give the root cause.
- No build, database commands, model calls, new dependencies or `.env*` reads. Never open campaign folders.

## Acceptance checks

- Show each changed test failing on the round 3 copy (`scratchpad\r4\r3copy`) and passing on round 4.
- From `apps/web`, run `npx vitest run src/lib/engine/private-content-check`, `npm run typecheck` and `npm test`. Paste the real output tails.

## If blocked

Write the done note saying what blocked you, then stop.
