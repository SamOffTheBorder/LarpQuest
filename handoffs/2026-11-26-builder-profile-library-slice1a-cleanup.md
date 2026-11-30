# Handoff: profile library slice 1A, approved-review cleanup

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

`handoffs/2026-11-26-done-profile-library-slice1a-fixes-review.md` (findings L1-L5).

## Fixes

1. L1: make the universes v1/v2 test (`universes.test.ts` ~772) fail when the version filter is removed (the mock must honour the version filter, or insert the newer row first). Show it fails under that mutation in a scratch copy.
2. L2: update `openspec/changes/profile-character-library/tasks.md:6` and `specs/.../spec.md:49` to match the allow-list recorded at design.md:67. Then run `openspec validate profile-character-library` from the project root and paste the output.
3. L3: extend the 1.3a scan to multi-line lists, aliases and trailing spaces if simple; otherwise list what remains in the done note.
4. L4/L5: `universes.test.ts:4` has one CRLF line in an LF file; make it LF. Change no other file's line endings. Report CR/LF counts for every file you touch.

## Not in scope

`src/lib/import/*`, `src/lib/profile/*`, slice 2/3 files, `account-deletion.*`.

## Rules

No build, database, git (including read-only), network or model calls. Never read `.env` files. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`.

## Acceptance

From `apps/web` in PowerShell: `npx vitest run src/lib/engine/universes.test.ts src/lib/engine/base-fields.test.ts` real output.

## Return

Done note: `handoffs/2026-11-26-done-profile-library-slice1a-cleanup.md`. Final message 10 lines or fewer.
