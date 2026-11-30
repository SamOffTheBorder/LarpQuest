# Handoff: review F2 follow-ups, part 1

To: Reviewer (Gemini via Antigravity). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief: `handoffs/2026-11-26-builder-f2-followups-part1.md` (the standard).
- Done note: `handoffs/2026-11-26-done-f2-followups-part1.md`.
- Original findings: `handoffs/2026-11-25-done-f2-round2-and-advisor-gm-only-review.md`, findings 1-3.

## Files

- `apps/web/src/app/stories/[storyId]/world/actions.ts` (`messageFor`) and `world/actions.test.ts`.
- `apps/web/src/lib/engine/world-advisor-visibility.test.ts`.
- `openspec/changes/database-privacy-hardening/tasks.md` (:62, :68) and `design.md` (:128), against `apps/web/src/lib/engine/world-advisor.ts`.

## Questions

1. Does `messageFor` map only `InsufficientRoleError` to the friendly text, with no user id, story id or role name in it, and leave other errors as before?
2. Does the actions test use the real error class and would it fail if the mapping were removed?
3. The visibility test now wraps the real membership module. Does the player case still prove the refusal happens before any story read (the `getStoryCalls === 0` check), and would it fail if `requireRole` were removed?
4. Are the cited `world-advisor.ts` lines correct now?
5. Were F5 files (`world/page.tsx`, `lib/engine/premise-edit.ts`, the F5 migration and SQL test) left untouched?
6. Re-run from `apps/web`: `npx vitest run "src/app/stories/[storyId]/world" src/lib/engine/world-advisor-visibility.test.ts` and `npm run typecheck`. Report each changed file's line ending (CRLF or LF counts) and whether it matches the rest of the file.

## Rules

- Review only; do not edit the files under review.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. No build, database, SQL, git, network or model calls. Never read `.env` files.

## Return

Done note at handoffs/2026-11-26-done-f2-followups-part1-review.md — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES.
