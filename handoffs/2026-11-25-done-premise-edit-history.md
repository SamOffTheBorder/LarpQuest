# Done: premise and arc-plan edit history (F5)

Handoff: `handoffs/2026-11-25-builder-premise-edit-history.md`. Builder: Claude Sonnet subagent.
Migration NOT applied, SQL test NOT run (no database/docker/supabase allowed).

## What was built

- `supabase/migrations/20261125000010_story_plan_edits.sql` (new): table `story_plan_edits` (source in gm/beat_check/story_creation; target in premise/arc_plan; index `story_plan_edits_story_idx`), RLS select only for owner/GM via `is_story_role` (policy `story_plan_edits_select`), no insert/update/delete policy. RPCs `apply_premise_edit` and `apply_arc_plan_edit`, security definer, revoked from public/anon/authenticated, granted to service_role.
- `apps/web/src/lib/engine/premise-edit.ts`: final write is the `apply_premise_edit` RPC (call at line 135; conflict result throws `PremiseEditConflictError` at line 142; RPC error throws `PremiseEditError('Could not save the premise.')`).
- `apps/web/src/lib/engine/world-authoring.ts`: `persistArcPlan(storyId, plan, {editorId, source})` calls `apply_arc_plan_edit` (lines 729-736); type `ArcPlanEditSource` line 718; `mutateBeat` takes a source (line 692).
- `apps/web/src/lib/supabase/database.types.ts`: `story_plan_edits` table types (line 2215) and Functions entries `apply_premise_edit` (2534), `apply_arc_plan_edit` (2543), both Returns string.
- `apps/web/src/lib/engine/story-plan-history.ts` (new): `listStoryPlanEdits(storyId, userId, limit=50)` (requireRole owner/gm first, then service-role read), `summarizePremiseEdit`, `summarizeArcPlanEdit`, types.
- `apps/web/src/app/stories/[storyId]/world/plan-history.tsx` (new): GM-only "Plan history", one collapsed `<details>` per edit, before/after, no restore button. Beat check and story creation show as "Beat check (automatic)" and "Story creation (automatic)".
- `apps/web/src/app/stories/[storyId]/world/page.tsx`: import lines 8-9; comment line 42; `const planEdits = isGM ? await listStoryPlanEdits(storyId, user.id) : [];` line 43; `<PlanHistory edits={planEdits} />` line 105 (after `<ArcPlanEditor>`).
- Tests: `premise-edit.test.ts` and `world-authoring.test.ts` edited; new `story-plan-history.test.ts`, `world/plan-history-page.test.ts`; new `supabase/tests/story_plan_edits.sql` (begin/rollback, not run).

## RPC return shapes

Both return text: 'applied', 'unchanged' or 'conflict'. 'conflict' is returned by the premise RPC only (stale `updated_at`). `apply_premise_edit` raises "Only the story owner or GM can edit the premise" for a player. `apply_arc_plan_edit` raises "Unknown arc plan edit source" for a bad source, "Story not found" for a missing story, and "Only the story owner or GM can edit the story plan" for a non-GM only when source = 'gm'.

## persistArcPlan root cause

The old code read the whole `turn_config` and wrote the whole object back, so a concurrent write of another key (`arc_plan_draft`, dice settings) could be lost. The RPC now sets only `arc_plan` under a row lock (`for update` + `jsonb_set`), and writes the history row in the same transaction.

## Caller mapping as built

| Caller | source |
|---|---|
| `setArcPlan` | 'gm' |
| `fireBeat` | 'gm' |
| `voidBeat` | 'gm' |
| `armBeat` | 'beat_check' |
| `addPrivateArmedBeat` | 'story_creation' |

`stashArcPlanDraft` and `clearArcPlanDraft` unchanged.

## Slice 8 text for the Manager

The new RPCs read and write `stories.world_ledger` (premise key) and `stories.turn_config` (arc_plan key). Add a line to this effect in `openspec/changes/database-privacy-hardening` `tasks.md` 8.0 and in the SQL header of `draft-migrations/20261124000008_stories_select_and_turn_config.sql`. Not edited by me (out of scope).

## Checks (PowerShell, apps/web, real output)

1. `npx vitest run premise-edit.test.ts world-authoring.test.ts world/premise-visibility.test.ts story-plan-history.test.ts world/plan-history-page.test.ts`: Test Files 5 passed (5), Tests 63 passed (63), exit=0.
2. `npx vitest run src/lib/engine`: Test Files 87 passed (87), Tests 1390 passed | 2 skipped (1392), exit=0.
3. `npm run typecheck` (`tsc --noEmit`): no output, exit=0.

## Skipped

- Migration not applied; `supabase/tests/story_plan_edits.sql` not run; no `supabase db advisors`/RLS coverage run. Manager to run after apply.
- No git commands run.

## Assertions changed in `premise-edit.test.ts` (tied to the old `.update` write path)

- 'writes with an updated_at guard and throws a typed conflict when 0 rows match' became 'passes the updated_at guard to the RPC and throws a typed conflict on a conflict result' (asserts `p_expected_updated_at` is ['v1'], uses `rpcOutcome = 'conflict'`, replacing the `matchedUpdatedAt` / `rowsUpdated = 0` assertions).
- Player test gained extra assertions (no reads, no RPC calls); stale-originals test gained a no-RPC check. Two new tests: RPC args, and RPC error is a `PremiseEditError` that is not a conflict.

## Decisions the brief did not settle

- `apply_arc_plan_edit` checks owner/GM only for source 'gm'; 'beat_check' and 'story_creation' are automatic writes made by service-role code after the caller's own role check, so the RPC does not re-check (the editor id is still recorded).
- Equal premise/plan returns 'unchanged' and writes no row.
- History list limited to 50 newest entries.
- Premise history shows only changed sections expanded; arc plan shows full before/after snapshots.

## Line endings (CR / LF byte counts)

| File | CR | LF |
|---|---|---|
| lib/engine/premise-edit.ts | 143 | 143 (CRLF) |
| lib/engine/world-authoring.ts | 850 | 850 (CRLF) |
| lib/supabase/database.types.ts | 3221 | 3221 (CRLF) |
| world/page.tsx | 110 | 110 (CRLF) |
| lib/engine/world-authoring.test.ts | 609 | 609 (CRLF) |
| lib/engine/premise-edit.test.ts | 0 | 181 (LF; I could not confirm its original ending without git, flag for review) |
| lib/engine/story-plan-history.test.ts | 0 | 93 (LF) |
| world/plan-history-page.test.ts | 0 | 112 (LF) |
| lib/engine/story-plan-history.ts | 0 | 151 (LF) |
| world/plan-history.tsx | 0 | 114 (LF) |
| migrations/20261125000010_story_plan_edits.sql | 0 | 164 (LF) |
| tests/story_plan_edits.sql | 0 | 187 (LF) |
