# Done: F2 round 2 text fixes and World Advisor owner/GM only

Date: 2026-11-25. Builder: Claude Sonnet subagent. Review: Claude Opus.

## Part A (text fixes)

- `openspec/changes/database-privacy-hardening/tasks.md` (CRLF kept):
  - 8.0 first bullet: names the existing guard `turn-panel-story.ts` / `turn-panel-story.test.ts` (`page.tsx:148`), says a test that no `'use client'` component takes a `Story` prop is still missing, mentions the advisor closure (finding 2).
  - 8.0 advisor bullet: lists the World Advisor as a member-reachable consumer, now closed by part B; `context.ts:276` source corrected to `turns.ts:1533` and `chapter-revision.ts:152` (finding 1a).
  - premise-edit bullet: client :93, write :134, `.from` :133 (confirmed in the file; finding 4). The read stays at :96.
- `draft-migrations/20261124000008_stories_select_and_turn_config.sql` header (LF kept): worded as asked. Checked against `supabase/migrations/`: only `20260906000002`, `20260907000001` and `20260812000001` mention `world_ledger`; `create_story` (20260817000003, 20261122000004), `upgrade_story_universe_version` (20260817000003), `pin_first_universe_for_story` (20261122000005/6) and `set_story_resolution` (20261123000020) are all `security definer` (finding 3).
- `proposal.md:7` and `design.md` Finding 2 (heading, plus a new `world_ledger` readers bullet after the :117-127 list): `world_ledger` added (finding 5).

## Part B (finding 1b)

Root cause: `askWorldAdvisor` only called `assertMember`, so any member could send the whole `world_ledger` (GM-private triggers and hook gates) to the model and be shown the answer.

- `apps/web/src/lib/engine/world-advisor.ts` `askWorldAdvisor`: `assertMember` replaced by `requireRole(storyId, userId, ['owner', 'gm'])`, the first statement, before `getStory` or any model call (so no tokens and no `usage_log` row for a refused caller).
- `world/actions.ts`: unchanged. Its existing try/catch already returns `{ status: 'error', message }` for the thrown refusal.
- `world/world-advisor-panel.tsx`: returns `null` when `!isGM` (after the hooks). `world/page.tsx` mounts it with `isGM = owner || gm member`. Stored answers were already GM-only (`listWorldAdvisorRequests` returns `[]` for players), so nothing else in the panel was for players.
- What a player sees now: no advisor section at all on the World page (the premise card and arc plan are unchanged).

## Callers of askWorldAdvisor / askWorldAdvisorAction

- `world/actions.ts:56` `askWorldAdvisor`, inside `askWorldAdvisorAction`: goes through the role check.
- `world-advisor-panel.tsx:82` `askWorldAdvisorAction`: only rendered for owner/GM; the server check applies regardless.
- Tests only otherwise. No other callers in `apps/web/src`.

## Tests

- `world-advisor-visibility.test.ts`: new `askWorldAdvisor role gate` block: player refused with zero `getStory` and zero model calls; owner and GM succeed. Test infrastructure changed: the `requireRole` mock now honours the hoisted role (it was a no-op), and `getStory` and `callStructured` mocks count calls. No assertion weakened or deleted; no existing test expected a player to get an answer.
- `world/actions.test.ts`: new test that a refusal from the advisor returns `{ status: 'error', message }`.

## Checks (from apps/web, PowerShell)

- vitest (the five files in the brief): 5 files passed, 25 tests passed, exit 0.
- `npm run typecheck`: exit 0.

## Line endings (by byte read; LF total / CRLF)

- tasks.md 101/101 (CRLF); proposal.md 56/0; design.md 459/0; the SQL 75/0 (LF)
- world-advisor.ts 291/291 (CRLF, as before); world-advisor-visibility.test.ts 157/157 (CRLF, as before)
- actions.test.ts 75/0; world-advisor-panel.tsx 121/0

## Skipped

Option A, the build, git, database and migration work, as instructed.
