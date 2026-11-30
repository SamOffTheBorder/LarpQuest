# Handoff: review profile library slices 2 and 3 (plus slice 1A cleanup)

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet subagents. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Slice 2/3 brief and done note: `handoffs/2026-11-26-builder-profile-library-slice2.md`, `handoffs/2026-11-26-done-profile-library-slice2.md`.
- Slice 1A cleanup brief and done note: `handoffs/2026-11-26-builder-profile-library-slice1a-cleanup.md`, `handoffs/2026-11-26-done-profile-library-slice1a-cleanup.md`.
- `openspec/changes/profile-character-library/` (design.md, specs/, tasks.md). `CLAUDE.md` rules 1-8.

## Questions

1. Migration `supabase/migrations/20261126000001_profile_character_library.sql`: RLS on both tables in that migration, owner-only (no `story_members` path lets another user read a library row); caps of 50 characters and 8 images enforced in the database, not only in app code; the bucket is private; storage policies limit paths to the owner; `search_path` set on any function. Is the `rls_coverage.sql` edit correct? (Do not run it.)
2. Privacy: does the story-to-library copy (D8) copy only base keys, the name and images the saver can already read? Can GM-private text, a hidden field or another member's private data reach a library row, the CLI output or a log? Check `story-copy.ts`, the actions and the CLI.
3. Authorization (Manager decision, check against it): "Save to my library" must be allowed only for the story owner, a GM, or the player who has claimed that character. Any other member is refused server-side. Report what the code does now; if it is open to any member, list it as fix-now.
4. "Use a character from my library": does it create the entity under the current story's schema, write `entity_history` (rule 3), and handle the player case honestly (the builder says a player claim always shows "unclaimed" because `assignEntity` needs owner or GM)? Say whether that is a bug, and the smallest fix.
5. Library page `/settings/characters`: name editable, owner-only, linked as "My characters". Image limits (2 MB skip on copy) reported to the user rather than silent?
6. Account export and deletion include the new tables and bucket objects.
7. CLI `scripts/copy-story-characters-to-library.ts`: `--dry-run` writes nothing; flags `--owner --story --entity|--entity-name`; it never prints the service key or private text; idempotent on rerun (no duplicates), or say if not.
8. `database.types.ts` hand edits match the migration.
9. Slice 1A cleanup L1-L4: verify each as its done note claims (L1 test fails if the version filter is removed — mutate in a scratch copy only).
10. Engine rule 1 grep over all changed files. Tests added fail without the code they cover (spot-mutate two).
11. Re-run from `apps/web` in PowerShell: `npx vitest run` on the profile, story-copy, account-deletion, universes and base-fields test files, and `npm run typecheck`. Failures only in `src/lib/import/vault-universe*` belong to another running builder; note them.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. No build, database, SQL, git (including read-only), network or model calls. Do not run the CLI or the migration. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-profile-library-slice2-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
