# Handoff: F5 test gap and F2 follow-ups, part 2

To: Builder (Claude Sonnet subagent). Review by another model afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- F5 round 2 review: `handoffs/2026-11-26-done-premise-edit-history-round2-review.md`, finding R1.
- F2 review: `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only-review.md`, citation-drift and inventory findings.
- Part 1 done note (already done, do not redo): `handoffs/2026-11-26-done-f2-followups-part1.md`.

The F5 migration `20261125000010_story_plan_edits.sql` is now applied to the local stack. Do not run SQL.

## Scope

1. **F5 R1 (tests only).** In `apps/web/src/app/stories/[storyId]/world/plan-history-page.test.ts`, add: the success path does not show "History unavailable."; on a failed history read the rest of the World tab still renders (pick a stable element). Each must fail if its behaviour broke.
2. **Citation drift.** In `openspec/changes/database-privacy-hardening/tasks.md` and `design.md`, fix any citation of `apps/web/src/lib/engine/premise-edit.ts` or `world/page.tsx` whose line no longer matches the code. Check every such citation against the current file.
3. **Inventories.** In the same change, add both F5 RPCs (read their names from the migration) to the slice 8 inventory, and the `story_plan_edits` select policy to the slice 10 `is_story_role` / role-helper inventory, in the same format as the neighbouring rows. Note that the policy already uses `can_read_private_story(story_id)`.

## Out of scope

- No code changes outside the one test file. No migration or SQL edits.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. No build, database, SQL, git (including read-only), network, real model or agy calls. No restarts. Never read `.env` files. Invented names in tests.

## Acceptance

Paste real output:
- From `apps/web` (PowerShell): `npx vitest run "src/app/stories/[storyId]/world"` and `npm run typecheck`.
- From the project root: `openspec validate database-privacy-hardening`.

Keep line endings (check CRLF/LF counts before and after; report them).

## Return

Done note: `handoffs/2026-11-26-done-f5-and-f2-followups-part2.md`. If blocked, write it there and stop. Final message 10 lines or fewer.
