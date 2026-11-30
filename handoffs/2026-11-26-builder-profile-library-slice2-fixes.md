# Handoff: profile library slices 2-3, review fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- `handoffs/2026-11-26-done-profile-library-slice2-review.md` (all findings, with file and line).
- `handoffs/2026-11-26-done-profile-library-slice2.md`, `openspec/changes/profile-character-library/` (design.md, specs/, tasks.md).

## Fixes (Manager decisions; the owner delegated open questions)

1. F1: "Save to my library" is allowed only for the story owner, a GM, or the player whose `controlled_by` equals the user. Spectators and other members are refused server-side in `story-copy.ts` (and the action), and the button on `entities/[entityId]/page.tsx` is shown only to those users. Tests for each role, including a refused spectator and a refused other player.
2. F2: when a player uses a library character, create the entity with `controlledBy: userId` so it is claimed by them; do not call `assignEntity` for a player. Owner/GM behaviour is unchanged. Test it.
3. F3: make the library image limit and the server-action body limit agree (lower the library limit to fit under the 3 MB action limit, or align as the review suggests; keep the 2 MB per-file rule). Test it.
4. F4: the "images skipped" message names the reason (over the 2 MB story limit).
5. F5: the character-like check also runs when the story has no universe (use the base schema); test it.
6. F6: the CLI is idempotent: a rerun for the same owner and character name makes no duplicate (skip and report "already in library"). Test it.
7. F8 (optional): strengthen the `rls_coverage.sql` check only if simple. Do not run it.
8. F7: no change. Record in the done note that the cap triggers fire on INSERT only and can race, as an accepted risk for a personal library.

Each fix gets a test that fails without it; say which failed first.

## Not in scope

`src/lib/import/*`, slice 1B, universes/base-fields files, other migrations. Do not apply the migration.

## Rules

- No genre, universe or media conditionals (rule 1). Invented names in tests.
- Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. Never read `.env` files.
- No build, database, SQL, git (including read-only), network, real model or agy calls. No new npm dependencies. Do not run the CLI or the migration. Do not mutate files in place for mutation tests; use a scratch copy.
- Keep each file's line endings; report CR/LF counts.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run` on each changed test file and `npm run typecheck`.

## Return

Done note: `handoffs/2026-11-26-done-profile-library-slice2-fixes.md` — each fix with files and lines, check output, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
