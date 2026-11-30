# Reviewer handoff: token usage meter (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-usage-meter-review.md

## Read first

- The brief: `handoffs/2026-11-25-builder-usage-meter.md`
- The Builder's done note: `handoffs/2026-11-25-done-usage-meter.md`
- Changed files: `apps/web/src/lib/engine/usage-meter.ts`, `usage-meter.test.ts`, `apps/web/src/app/settings/usage/page.tsx`, `apps/web/src/components/user-menu.tsx`

## Questions to answer

1. Privacy: is the query limited to the signed-in user (and does RLS back it), with no other user's rows, emails or keys reachable? Is `?period=` validated so a bad value can't break the query?
2. Connection mapping: does the prefix table match the model strings each route really writes (Claude bridge, agy, Ollama, OpenRouter)? Can a string match the wrong prefix? Is it a data table, not scattered branches?
3. Aggregation: period boundaries, failed calls with tokens, null token or cost values, and the 10,000-row cap and its partial-totals notice. Is the cap applied newest first so the shown period is honest?
4. Cost: summed from `cost_usd` only, no invented prices; numeric strings from Postgres parsed correctly.
5. Page: Next.js 16 rules (async `searchParams`, `requireUser()`), the bar widths with zero totals (no NaN), accessible labels.
6. Is the coverage list in the done note accurate? Check whether the Claude bridge and Ollama paths record token counts, so the owner knows whether those rows show 0.
7. Do the tests fail without the code they cover?

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- Other Builders may be editing `character-refs*` and `src/lib/world-map/`. If a test fails there, say so and judge this change on its own diff.
- Run `npm run typecheck` and `npm test` from `apps/web` and paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
