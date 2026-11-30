# Handoff: review F2 round 2 text fixes and the World Advisor role gate

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Round 1 review: `handoffs/2026-11-25-done-f2-world-ledger-and-n2-review.md`.
- Fix brief: `handoffs/2026-11-25-builder-f2-round2-and-advisor-gm-only.md`. It holds the Manager's decision (option B: asking the advisor is owner and GM only); judge against it.
- Fix done note: `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only.md`.

## Files

- Part A:
  - `openspec/changes/database-privacy-hardening/tasks.md`, `proposal.md` and `design.md`;
  - `openspec/changes/database-privacy-hardening/draft-migrations/20261124000008_stories_select_and_turn_config.sql`.
- Part B:
  - `apps/web/src/lib/engine/world-advisor.ts`;
  - `apps/web/src/app/stories/[storyId]/world/actions.ts` and `world-advisor-panel.tsx`, plus `world/page.tsx` where the panel is mounted;
  - `apps/web/src/lib/engine/world-advisor-visibility.test.ts` and `apps/web/src/app/stories/[storyId]/world/actions.test.ts`.

## Standard

- Every round 1 finding is resolved: 1a, 2, 3, 4 and 5.
- A player can no longer get any answer generated from `world_ledger` through the advisor.
- A refused call costs no tokens and writes no `usage_log` row.
- Owners and GMs keep the advisor working as before.
- CLAUDE.md rules 1-8 hold.

## Questions

1. **The role gate.**
   - Does `requireRole(storyId, userId, ['owner', 'gm'])` run before `getStory`, before context building, and before any model call or `usage_log` write?
   - Is there any other path that turns `world_ledger` into text a player receives? Check for other server actions in `world/`, API routes, the advisor's stored-answer readers, and anything that calls `buildAdvisorContext`.
   - Check the role names against `membership.ts` and the `story_members` role values. A misspelled role would silently lock out GMs.
2. **The panel.** It now returns `null` for non-GMs. Is `isGM` computed on the server, from the same role rule? A client-only flag hides the form but does not protect anything. The real protection is the server check, so confirm that the server check alone is enough. Does the owner count as GM in `isGM`?
3. **The action.** It was left unchanged on the grounds that its try/catch already returns an error state. Does the error state leak anything useful? For example, does it echo a stack trace, or a message that names ledger content?
4. **Tests.**
   - Does the player-refused test really prove that `getStory` and the model are never called? Check that the mocks would record a call if one happened.
   - The `requireRole` mock was changed to honour the role. Could that change hide a bug the old mock caught? Do the earlier tests in that file still test what they did?
5. **Part A.**
   - Spot-check the corrected line numbers (`premise-edit.ts` :93, :133, :134; `turns.ts:1533`; `chapter-revision.ts:152`). A parallel build (F5, premise edit history) may have edited `premise-edit.ts` since. If its numbers have moved, check that the referenced code (the service client, `.from('stories')` and the write) was at those lines before F5, and record the drift as a note, not a finding against this fix.
   - Check the function list in the SQL header against `supabase/migrations/`.
   - Confirm `proposal.md` and `design.md` now name `world_ledger` everywhere they named only `turn_config`.
   - Run `openspec validate database-privacy-hardening` from the project root.
6. Re-run vitest on the five files listed in the fix brief's acceptance checks, and `npm run typecheck`, from `apps/web` in PowerShell. Confirm line endings by byte count for every changed file: `tasks.md`, `world-advisor.ts` and `world-advisor-visibility.test.ts` should be CRLF, and the others LF.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault.
- No build, database, SQL, git (not even read-only git), network, real model or agy calls. Do not restart any process.
- Review only; do not edit the files under review.

## Return

Write the review at `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only-review.md`. It holds:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.
