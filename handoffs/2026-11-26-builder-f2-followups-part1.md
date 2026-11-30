# Handoff: F2 follow-ups, part 1 (non-F5 parts)

To: Builder (Claude Sonnet subagent). Review by another model afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only-review.md`, findings 1-3.
- `CLAUDE.md` rules 1-8.

## Scope

1. **Friendly refusal (Manager decision on finding 3).** In `apps/web/src/app/stories/[storyId]/world/actions.ts`, `messageFor` maps `InsufficientRoleError` (from `apps/web/src/lib/engine/membership.ts`) to a short message such as "Only the GM can do that." It must not include user ids, story ids or role names. Other errors keep their current behaviour.
2. **Test with the real error.** `world/actions.test.ts:61` constructs the real `InsufficientRoleError` instead of a stand-in, and asserts the friendly text and that no id appears.
3. **Tighten** `apps/web/src/lib/engine/world-advisor-visibility.test.ts:113`: replace the bare `rejects.toThrow()` with the specific error class.
4. **Citation drift, specs only.** `world-advisor.ts` lines moved (:177 to about :180). Update the line citations in `openspec/changes/database-privacy-hardening/tasks.md` (:62, :68) and `design.md` (:128) to the real current lines. Grep those two files for other citations of `world-advisor.ts` and fix any that are wrong.

## Out of scope (F5 is under review)

- Do not edit `world/page.tsx`, `lib/engine/premise-edit.ts`, the F5 migration or its SQL test, and do not fix citations that point at those two files.
- Do not add F5 RPCs or the `story_plan_edits` policy to any inventory yet.
- No other files. Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. No build, database, SQL, git (including read-only), network, real model or agy calls. No restarts. Never read `.env` files.
- Tests use invented names.

## Acceptance

From `apps/web` in PowerShell, paste real output:
- `npx vitest run "src/app/stories/[storyId]/world" src/lib/engine/world-advisor-visibility.test.ts`
- `npm run typecheck`
- From the project root: `openspec validate database-privacy-hardening`

Keep line endings; report byte counts for changed files.

## Return

Done note: `handoffs/2026-11-26-done-f2-followups-part1.md` — changes with file and line, check output, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
