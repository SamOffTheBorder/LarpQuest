# Reviewer handoff: usage meter round 2 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-usage-meter-review-2.md

## Read first

- Your round 1 review: `handoffs/2026-11-25-done-usage-meter-review.md`
- The Builder's done note, Round 2 section: `handoffs/2026-11-25-done-usage-meter.md`
- Changed files: `apps/web/src/lib/engine/usage-fetch.ts` (new), `usage-fetch.test.ts`, `usage-meter.ts`, `usage-meter.test.ts`, `apps/web/src/app/settings/usage/page.tsx`

## Questions to answer

1. Is each round 1 finding fixed, and does each new test fail without its fix?
2. Paging: does `fetchUsageRows` page past PostgREST's 1000-row cap, newest first, stop at 10,000 with `capped` set, and handle an empty or short last page and a page error?
3. agy rows: shown as calls only, never as "0 tokens"?
4. Anything new: privacy (signed-in user only), NaN with zero totals, Next.js 16 page rules.

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- Other Builders may be editing `chapter-illustration*`, `turns.ts`, `chapter-images.tsx` and Voice Lab files. If a test fails there, say so and judge this change on its own diff.
- Run `npm run typecheck` and `npm test` from `apps/web` and paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
