# Handoff: review F5, before/after history for premise and story-plan edits

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief: `handoffs/2026-11-25-builder-premise-edit-history.md`. It holds the Manager's design decisions; judge against them.
- Done note: `handoffs/2026-11-25-done-premise-edit-history.md`.
- `CLAUDE.md`, rules 1-8.

## Files

- `supabase/migrations/20261125000010_story_plan_edits.sql` and `supabase/tests/story_plan_edits.sql`.
- `apps/web/src/lib/engine/premise-edit.ts` and `premise-edit.test.ts`.
- `apps/web/src/lib/engine/world-authoring.ts` (`mutateBeat`, `persistArcPlan` and the beat writers) and `world-authoring.test.ts`.
- `apps/web/src/lib/engine/story-plan-history.ts` and `story-plan-history.test.ts`.
- `apps/web/src/app/stories/[storyId]/world/plan-history.tsx`, `world/page.tsx` and `world/plan-history-page.test.ts`.
- `apps/web/src/lib/supabase/database.types.ts`: the `story_plan_edits` table and both functions.
- Callers: `world/actions.ts`, `beat-check.ts` and `premise.ts`.
- Patterns the brief named: `20260906000002_world_advisor.sql` and `20260907000001_gm_canon_edit.sql`.

## Standard

- Players and spectators can read no history row, by RLS and in the app.
- Only the service role can run either RPC.
- Every applied edit writes exactly one row, in the same transaction as the write. A conflict, a refusal or an unchanged value writes nothing.
- Each RPC changes only its own key. Other `world_ledger` and `turn_config` keys survive.
- `setPremiseSections` keeps its role check, validation, originals compare and conflict error.
- CLAUDE.md rules 1-8 hold.

## Questions

1. **Null and missing values.** `jsonb_set` on a NULL target returns NULL. What does each RPC do when `world_ledger` or `turn_config` is NULL, or has no `premise` or `arc_plan` key yet? Could a first edit wipe the column or silently do nothing? Check the column defaults and constraints in `supabase/migrations/`.
2. **The `updated_at` check.**
   - Does anything bump `stories.updated_at` on write: a trigger, or the RPC itself? If nothing does, the conflict check can never fire after the first save. Compare with what the old `.update` path did.
   - Precision: Postgres keeps microseconds. Trace how the app reads `updated_at` and passes it back. If it goes through a JS `Date`, the milliseconds-only value never equals the stored one, and every save conflicts.
   - Does an arc-plan write, including an automatic beat-check arm, change `updated_at`? If it does, a GM editing the premise gets a conflict after a beat check. Say whether that is new or was already true.
3. **The RPCs.**
   - `security definer` with `set search_path = public, pg_temp`. Revoked from `public`, `anon` and `authenticated`, and granted to `service_role` only.
   - The owner/GM check in `apply_premise_edit`, and in `apply_arc_plan_edit` for source `'gm'`.
   - The builder skipped the role check for `'beat_check'` and `'story_creation'`. Trace both callers. Can a user-triggered path reach either source without its own owner/GM or creator check?
   - `for update` before the read. The equality test for "unchanged". An unknown source is refused.
4. **Table and RLS.** RLS is enabled. The one select policy uses `is_story_role(story_id, array['owner', 'gm'])`. There is no insert, update or delete policy, and table privileges are revoked the way recent migrations do it. `editor_id` references users the way other tables do. Only the edited subtree is stored, never the whole ledger or `turn_config`. The index is on `(story_id, created_at desc)`.
5. **App code.**
   - `listStoryPlanEdits` calls `requireRole` before any read.
   - `world/page.tsx` fetches history only when `isGM`, and `isGM` includes the owner.
   - `plan-history.tsx` renders text safely, with no `dangerouslySetInnerHTML`.
   - Editor names are resolved the way the World tab already does it.
   - The caller mapping matches the brief's table. `stashArcPlanDraft` and `clearArcPlanDraft` are unchanged.
   - The new table is in no export, sheet or share path.
6. **The SQL test.** Read it statically; do not run it. Does it cover every case in the brief's SQL test list? Would each case fail if the behaviour broke? Is it wrapped in `begin` / `rollback`?
7. **The Vitest tests.** Would the mocks record a read or RPC call if one happened? Name the assertions changed in `premise-edit.test.ts`, and confirm each change follows the move from `.update` to the RPC rather than weakening the test.
8. **Types.** The `database.types.ts` Args and Returns match the SQL signatures.
9. Re-run from `apps/web` in PowerShell:
   - `npx vitest run src/lib/engine/premise-edit.test.ts src/lib/engine/world-authoring.test.ts src/lib/engine/story-plan-history.test.ts "src/app/stories/[storyId]/world/plan-history-page.test.ts" "src/app/stories/[storyId]/world/premise-visibility.test.ts"`
   - `npm run typecheck`

   Confirm the line endings in the done note's table by byte count. `premise-edit.test.ts` is LF. It is new since the last commit, so its original ending cannot be known; that is not a finding.

## Already known (do not re-report)

The F2 round 2 review noted that the `database-privacy-hardening` slice 8 inventory (`tasks.md` 8.0, :69, and the draft SQL header) lacks both RPCs. It also noted that the new select policy uses `is_story_role`, which that draft change plans to revoke, so the policy belongs in its slice 10 inventory. The Manager will route both.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault.
- No build, database, SQL, `supabase` command, git (not even read-only git), network, real model or agy calls. Do not restart any process.
- Review only; do not edit the files under review.

## Return

Write the review at `handoffs/2026-11-26-done-premise-edit-history-review.md`. It holds:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.

Keep your final message to 10 lines or fewer.
