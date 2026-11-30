# Handoff: review profile library slice 1A fixes

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet subagent. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-profile-library-slice1a-fixes.md`.
- Done note: `handoffs/2026-11-26-done-profile-library-slice1a-fixes.md`.
- Prior review: `handoffs/2026-11-26-done-profile-library-slice1a-review.md`.

## Questions

1. Is each fix 1-5 implemented and tested as the brief says? Cite file:line.
2. Fix 1: the author says the old-version tests cannot fail without a fix because the code was already correct. Mutate the loader in a scratch copy (e.g. ignore the pinned version, load latest) and confirm the new turns/dice/universes tests fail.
3. Fix 2: does the tightened 1.3a scan catch `.select(CONST)` and the forms the prior review named? Is the allow-list aligned with the spec or the deviation recorded in design.md?
4. Fix 3: collision rule in both `createUniverse` and `publishUniverseVersion`; type mismatch still rejected. The author says "description wins" cannot apply because the field schema has no per-field description; verify that claim against the schema.
5. Fix 4 and 5: warning reaches the app path; label-only edit allowed while type changes stay blocked; "draft does not parse" note shown.
6. Line endings: the slice 1A done note said `base-fields.test.ts` was LF; it is now CRLF. Was it converted wholesale by this job? Report counts for every changed file and whether any file's line-ending style changed. (No conversion wanted; just report.)
7. Engine rule 1 grep.
8. Re-run from `apps/web` in PowerShell: `npx vitest run` on the changed test files and `npm run typecheck`. Errors only in `lib/profile/*` or `account-deletion.test.ts` (other builder) are not this job's; note them.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. No build, database, git (including read-only), network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-profile-library-slice1a-fixes-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
