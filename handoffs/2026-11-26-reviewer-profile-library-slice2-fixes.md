# Handoff: review profile library slice 2 fixes plus the save-permission change

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet subagent (F1-F6, F8) and the Manager (permission change). Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- `handoffs/2026-11-26-done-profile-library-slice2-review.md` (the findings being fixed), `handoffs/2026-11-26-builder-profile-library-slice2-fixes.md` (the brief), `handoffs/2026-11-26-done-profile-library-slice2-fixes.md` (the done note).
- Files: `apps/web/src/lib/profile/story-copy.ts` and `.test.ts`, `image-messages.ts` and `.test.ts`, `apps/web/src/app/stories/[storyId]/entities/library-actions.ts`, `.../entities/[entityId]/page.tsx`, the copy CLI `apps/web/scripts/copy-story-characters-to-library.ts`, `apps/web/supabase/tests/rls_coverage.sql` (path may be `supabase/tests/`).

## Manager changes after the brief (review these closely)

1. Owner ruling 2026-11-26: "Allow it for every player rank right now". This replaces F1. `canSaveEntityToLibrary(storyId, userId)` now returns true for owner, gm, player and spectator; the page button and `saveEntityToLibrary` use it. Is anything GM-private reachable by a spectator through the copy (base keys, name, images only)? Is the rule consistent between button and server?
2. Bug: "Could not read the character: permission denied for function is_story_member". Root cause: the action read `entities` and `entity_reference_images` through the user-scoped client; their select policies call `is_story_member`, whose EXECUTE is revoked from `authenticated` (migration 20260813000001). Fix: `saveCharacterToLibrary` passes the service-role client as `db` and `service`, user-scoped client only as `libraryDb`. Check: membership is verified (`assertMember`) before any service-role read; entity is filtered by both story_id and entity id; image paths are prefix-checked before download; no service-role write touches the library; the user-scoped library writes do not hit a policy that calls `is_story_member` (check the migration and storage policies); other call sites of `saveEntityToLibrary` and `importLibraryCharacter` (action `useLibraryCharacter`) for the same user-scoped-read problem.

## Questions

1. Are F2-F6 and F8 done as the brief says, with tests that fail without the code? Spot-mutate two in a scratch copy.
2. Any authorization or privacy hole in the two Manager changes above?
3. Engine rule 1 grep over changed files. CR/LF counts.
4. From `apps/web` in PowerShell: `npx vitest run src/lib/profile` and `npm run typecheck`, real output.

## Rules

Review only; do not edit files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. No build, database, SQL, git (including read-only), network or model calls. Do not run the CLI or the migration. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-profile-library-slice2-fixes-review.md`: ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
