# Handoff: review premise and plan visibility

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Brief: `handoffs/2026-11-25-builder-premise-and-plan-visibility.md`
- Done note: `handoffs/2026-11-25-done-premise-and-plan-visibility.md`

## Files

All under `apps/web/src`.

New:
- `lib/engine/public-premise.ts` and its test
- `lib/engine/premise-edit.ts` and its test
- `app/stories/[storyId]/world/premise-card.tsx`
- `app/stories/[storyId]/world/premise-editor.tsx`
- `app/stories/[storyId]/world/premise-visibility.test.ts`

Edited:
- `world/page.tsx`
- `world/actions.ts`
- `world/action-state.ts`
- `world/arc-plan.tsx`
- `app/stories/[storyId]/page.tsx`

## Questions to answer

1. **Allowlist reader:** can `privateTrigger`, hook gates or any GM-private text reach member-visible output? Look for paths through malformed or legacy ledgers too.
2. **Editor:**
   - Is the auth check correct (owner or GM, done server-side in the engine)?
   - Does the merge keep the other ledger keys and the cast?
   - Does an empty box remove only that section?
   - Is there any race with other `world_ledger` writers?
   - Check that the edit doesn't break narrator context. The narrator reads `world_ledger`.
3. **Next.js 16:** are the server actions and page conventions correct? See `CLAUDE.md` and `node_modules/next/dist/docs/` if needed.
4. **The builder's RLS finding:** members can select the whole `stories` row, including `world_ledger.premise` triggers and hook gates, `turn_config.arc_plan` GM-private arcs, unfired beats and `arc_plan_draft`. Verify it from the migrations: is it real? Rank its severity. Recommend a fix direction for the owner, for example:
   - strip at approve time, plus a backfill;
   - move GM-private data to a GM-only table;
   - column-level revoke plus a member-safe view or RPC.

   Name the migration files that set it up. Do not write a migration.

## Rules

- No build, no database, no git, no real model calls.
- Run vitest in PowerShell.

## Return

Write `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md` with:
- findings ranked, each with file and line;
- each finding marked fix-now or owner-decision;
- a verdict of APPROVE or REQUEST CHANGES.
