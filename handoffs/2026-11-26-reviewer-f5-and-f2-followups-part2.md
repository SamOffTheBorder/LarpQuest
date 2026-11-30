# Handoff: review F5 tests and F2 follow-ups, part 2

To: Reviewer (Gemini via Antigravity). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-f5-and-f2-followups-part2.md`.
- Done note: `handoffs/2026-11-26-done-f5-and-f2-followups-part2.md`.

## Files

- `apps/web/src/app/stories/[storyId]/world/plan-history-page.test.ts`.
- `openspec/changes/database-privacy-hardening/tasks.md` and `design.md`, against `apps/web/src/lib/engine/premise-edit.ts`, `apps/web/src/app/stories/[storyId]/world/page.tsx` and `supabase/migrations/20261125000010_story_plan_edits.sql`.

## Questions

1. Would each new test fail if its behaviour broke? (Success path: "History unavailable." absent. Failed history read: the rest of the World tab still renders.) Describe the mutation you reasoned about for each.
2. Is every citation of `premise-edit.ts` and `world/page.tsx` in those two spec files correct against the current code?
3. Do the slice 8 inventory rows name the real RPC names from the migration, and does the slice 10 row name the real policy and helper? Same format as the neighbouring rows?
4. Were any files changed outside the brief's scope?
5. Re-run from `apps/web`: `npx vitest run "src/app/stories/[storyId]/world"` and `npm run typecheck`; from the root: `openspec validate database-privacy-hardening`. Report line endings for changed files.

## Rules

- Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. No build, database, SQL, git, network or model calls. Never read `.env` files.

## Return

Done note at handoffs/2026-11-26-done-f5-and-f2-followups-part2-review.md — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES.
