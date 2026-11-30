# Handoff: re-review F5 premise and story-plan history, round 2

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Your round 1 review: `handoffs/2026-11-26-done-premise-edit-history-review.md`. Its findings F1-F8 are the baseline.
- Fix brief: `handoffs/2026-11-26-builder-premise-edit-history-fixes.md`. It holds the Manager's decisions; judge against them. F5, F6, the arc-plan half of F7 and the minor notes were logged as follow-ups on purpose; do not re-report them.
- Fix done note: `handoffs/2026-11-26-done-premise-edit-history-fixes.md`.
- `CLAUDE.md`, rules 1-8.

## Evidence from the Manager

The Manager ran the migration and the SQL test together in one transaction on the local stack and rolled it back: `begin;` + `supabase/migrations/20261125000010_story_plan_edits.sql` + `supabase/tests/story_plan_edits.sql` lines 13-185 + `rollback;`, with `psql -v ON_ERROR_STOP=1`. Output:

```
NOTICE:  rows before: 0
NOTICE:  rows after RPC checks: 2
NOTICE:  story_plan_edits: all checks passed
exit=0
```

Afterwards `to_regclass('public.story_plan_edits')` was empty: nothing stayed applied. You do not run SQL yourself.

## Files

- `supabase/migrations/20261125000010_story_plan_edits.sql` and `supabase/tests/story_plan_edits.sql`.
- `apps/web/src/lib/engine/premise-edit.ts` and `premise-edit.test.ts`.
- `apps/web/src/app/stories/[storyId]/world/page.tsx`, `world/plan-history.tsx` and `world/plan-history-page.test.ts`.

## Questions

1. For each of F1, F2, F3, F4, F7 (premise half) and F8: fixed, partly fixed or not fixed, with file and line.
2. The policy now uses `can_read_private_story(story_id)` `for select to authenticated`. Check the grants against `20261122000002_gm_only_rule_visibility.sql:39-52`. Does SQL case 6 prove both halves: a player sees 0 rows and a GM sees the rows, under a real `authenticated` role with `auth.uid()` set? The done note says the owner is not tested explicitly in case 6; say whether that matters, given the helper checks `('owner','gm')`.
3. Could a case pass for the wrong reason, for example a count of 0 because the claims were not set rather than because RLS filtered the rows?
4. The premise no-op: is "no section changed" computed against the same originals the conflict check uses? Can a real change be skipped by mistake, for example clearing a section to empty when the stored key is missing?
5. "History unavailable." shows only on a failed read, not on an empty history, and the rest of the World tab still renders.
6. Would each new test fail if its behaviour broke? Were any assertions weakened?
7. Anything new the fixes introduced.
8. Re-run from `apps/web` in PowerShell:
   - `npx vitest run src/lib/engine/premise-edit.test.ts src/lib/engine/world-authoring.test.ts src/lib/engine/story-plan-history.test.ts "src/app/stories/[storyId]/world/plan-history-page.test.ts" "src/app/stories/[storyId]/world/premise-visibility.test.ts"`
   - `npm run typecheck`

   Confirm the done note's line endings by byte count.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault.
- No build, database, SQL, `supabase` command, git (not even read-only git), network, real model or agy calls. Do not restart any process. Never read `.env` files.
- Review only; do not edit the files under review.

## Return

Write the review at `handoffs/2026-11-26-done-premise-edit-history-round2-review.md`: the F1-F8 status table, ranked findings with file and line (each fix-now or owner-decision), the check output, and APPROVE or REQUEST CHANGES. Keep your final message to 10 lines or fewer.
