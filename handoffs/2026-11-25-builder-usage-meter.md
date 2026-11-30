# Builder handoff: token usage meter in settings (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-usage-meter.md

## Goal

The owner asked: "Make sure to have a token usage meter for the Claude connection/other models too that can be seen in settings". Add a Usage section in account settings that shows the signed-in user's token use per model and per connection (Claude bridge, OpenRouter, agy, local models and any others found), read from `usage_log`.

## Read first

- `apps/web/AGENTS.md` and the Next docs it points to (this is Next.js 16).
- `apps/web/src/app/settings/` (layout or nav, and `spending/page.tsx` as the pattern to follow).
- `supabase/migrations/20260812000006_api_keys_and_usage.sql` (the `usage_log` columns) and `supabase/migrations/20261124000004_usage_log_select.sql` (the select policy).
- `apps/web/src/lib/ai/usage.ts`, `apps/web/src/lib/ai/gateway.ts`, `apps/web/src/lib/ai/media-gateway.ts`, and the Claude bridge code (find it from `src/lib/ai/claude-bridge.test.ts`).

## Scope

1. A pure aggregator, for example `apps/web/src/lib/engine/usage-meter.ts` with a colocated test. It takes rows and returns totals per connection and per model: calls, failed calls, prompt tokens, completion tokens, total tokens and cost. Periods: last 24 hours, 7 days, 30 days and all time.
2. Map each `model` string to a connection with a data table, not branches scattered through the code. Find the real model strings each route writes (Claude bridge, OpenRouter, agy images, local). Unknown strings go to "Other" and are still counted.
3. A page `apps/web/src/app/settings/usage/page.tsx`, linked from the settings navigation. It shows a meter per connection: a bar of its share of tokens in the chosen period, plus the numbers, and a table per model. Cost shows $0.00 where the route is free (for example the Claude subscription bridge); do not invent prices.
4. Read rows the same way the Spending page does, limited to the signed-in user. Use the period filter in the query, and do not load unbounded rows: either aggregate in the query or cap and say so on the page.
5. Coverage list in the done note: which model calls write a `usage_log` row today and which do not (for example the Voice Lab sidecar's local LLM, agy images, the Claude bridge). Do not add logging to Python or the sidecar; list the gaps for the owner.

## Out of scope

- No migration and no change to `usage_log`. No change to the spend cap.
- Do not edit `src/lib/engine/character-refs*`, `chapter-illustration*`, Voice Lab files or `src/lib/world-map/`; other agents are working there.

## Rules

- Project rules 1-8; no conditionals on genre, universe or media type.
- No new dependencies, no `.env*` reads, no build, database or supabase commands, no real model calls. Do not restart the owner's processes.
- Never put the owner's email or any key in code, tests or the done note.

## Acceptance checks

- The aggregator test covers each period, unknown models, failed calls with tokens, and a connection with zero rows.
- From `apps/web`, run `npm run typecheck` and `npm test` and paste the real tails. If a test fails in another agent's files, say so.

## If blocked

Write the done note saying what blocked you, then stop.
