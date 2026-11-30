# Handoff: re-review premise fixes

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- First review: `handoffs/2026-11-25-done-premise-and-plan-visibility-review.md` (F1-F6).
- Fix brief: `handoffs/2026-11-25-builder-premise-fixes.md`.
- Done note: `handoffs/2026-11-25-done-premise-fixes.md`.

## Files (under `apps/web/src`)

- Changed: `app/stories/[storyId]/page.tsx`, `turn-panel.tsx`, `world/page.tsx`, `world/premise-card.tsx`, `lib/engine/premise-edit.ts` and its test.
- New: `app/stories/[storyId]/turn-panel-story.ts` and its test, `lib/engine/premise-sections.ts` and its test.

## Questions to answer

1. **F1:** Can any client component still receive `worldLedger`, `turnConfig` or other GM-private story fields? Check every `'use client'` component under `app/stories/[storyId]` that takes story-derived props, not only `TurnPanel`.
2. **F3:** Is the optimistic `updated_at` check sound? Is `updated_at` actually bumped by a trigger on `stories` (check the migrations)? Does the value round-trip exactly (timestamp precision, string format through PostgREST)? If it does not, every save would conflict. Does zero rows reliably mean a conflict, or could RLS also return zero rows?
3. **F4:** Are untouched sections preserved exactly? Is validation of changed sections still enforced?
4. **F6:** Are the keys correct?

F2 and F5 are owner decisions. Don't count them as failures.

## Rules

- No build, database, git or real model calls.
- Run vitest in PowerShell.

## Return

Write `handoffs/2026-11-25-done-premise-fixes-review.md` with:
- findings ranked, each with file and line;
- each finding marked fix-now or owner-decision;
- a verdict of APPROVE or REQUEST CHANGES.
