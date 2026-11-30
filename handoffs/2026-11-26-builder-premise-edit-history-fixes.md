# Handoff: F5 premise and story-plan history, round 2 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The Opus review asked for changes: `handoffs/2026-11-26-done-premise-edit-history-review.md`. Read all of it. Your round 1 brief and done note are `handoffs/2026-11-25-builder-premise-edit-history.md` and `handoffs/2026-11-25-done-premise-edit-history.md`. The owner told the Manager to settle open questions; the decisions below are the Manager's.

Migration `20261125000010` is **not applied** to any database yet, so you edit it in place. Do not add a new migration.

## Files

- `supabase/migrations/20261125000010_story_plan_edits.sql`
- `supabase/tests/story_plan_edits.sql`
- `apps/web/src/lib/engine/premise-edit.ts` and `premise-edit.test.ts`
- `apps/web/src/app/stories/[storyId]/world/page.tsx`, `world/plan-history.tsx` and `world/plan-history-page.test.ts`
- `apps/web/src/lib/supabase/database.types.ts` only if a signature changes (it should not)

Keep every file's current line ending (the review's table lists them) and report each by byte count.

## Fixes (Manager decisions)

1. **F1, SQL case 2.** Pass a token that cannot equal the stored `updated_at`, for example `stale - interval '1 millisecond'`. Add a comment that one transaction cannot show the trigger bump, so the case proves only that a mismatched token conflicts.
2. **F2, the select policy.** Switch it from `is_story_role(...)` to `can_read_private_story(story_id)`, `for select to authenticated`. That helper is defined and granted to `authenticated` in `20261122000002_gm_only_rule_visibility.sql:27-41`; `20261123000013_gatekeeper_rulings.sql:38` uses it the same way. Do not grant `is_story_role` to `authenticated` anywhere, including in the test. SQL case 6 then needs no helper grants: a player selecting as `authenticated` sees 0 rows, and a GM and the owner see their story's rows. Make sure case 6 sets the JWT claims so `auth.uid()` resolves, the way other tests in `supabase/tests/` do.
3. **F3, house style.** Follow `20261122000002:46-52` and `20261123000013:38-42`: `revoke all on story_plan_edits from public, anon, authenticated; grant select on story_plan_edits to authenticated; grant all on story_plan_edits to service_role;`. Keep the RPC grants as they are (service role only).
4. **F4, page fallback.** In `world/page.tsx`, catch a failed history read. Show the text "History unavailable." in the history section, not an empty list, and keep the rest of the World tab rendering. Add a test where `listStoryPlanEdits` rejects: the page renders and shows that text.
5. **F7, premise no-op.** In `premise-edit.ts`, when no section changed compared with the originals, return without calling the RPC: no write and no history row. Add a test for a story with no `premise` key saved unchanged: the RPC mock records no call. Keep the role check, validation, originals compare and conflict error exactly as they are.
6. **F8.** Add a test in `plan-history-page.test.ts` with `owner = true` and a non-gm member role. Expect one history call.

## Logged, not fixed in this round

Do not change these. The Manager logs them as follow-ups:
- F5: beat writers read the plan without the lock (pre-existing race).
- F6: twelve whole-`turn_config` writers can write back a stale `arc_plan`.
- F7 arc-plan half: a no-op save over un-normalised data can log a row that differs only by defaults.
- The review's minor notes.

## Out of scope

- No other file. Do not touch `world-authoring.ts`, the RPC bodies or their grants, callers, exports or other migrations.
- Never open `HunterXHunterLarp/`, `NarutoLarp/`, any vault or any `storyforge-import.json`. Tests use invented names only.
- No build, database, SQL execution, `supabase` command, git (including stash and read-only commands), network, real model or agy calls. Do not restart any process. Never read `.env` files. Read the SQL test statically; you cannot run it. The Manager runs it after review.

## Acceptance checks

From `apps/web`, in PowerShell, run and paste the real output:
- `npx vitest run src/lib/engine/premise-edit.test.ts src/lib/engine/world-authoring.test.ts src/lib/engine/story-plan-history.test.ts "src/app/stories/[storyId]/world/plan-history-page.test.ts" "src/app/stories/[storyId]/world/premise-visibility.test.ts"`
- `npm run typecheck`

Do not weaken or delete an existing assertion.

## Return

Write the done note at `handoffs/2026-11-26-done-premise-edit-history-fixes.md`: each fix with file and line, the new tests, the check output, the line-ending counts, and anything skipped or unsettled. If blocked, write the blocker there and stop. Final message: 10 lines or fewer.
