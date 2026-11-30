# Handoff: profile character library, slices 2 and 3 (library, profile UI, story copy both ways)

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why now

The owner asked (2026-11-26) to have their four campaign characters as ready-made characters on their own profile, editable there including the name, and for every button needed to start a story and use them to be in the UI. Build it now; do slice 2 first, then slice 3.

## Read

- `openspec/changes/profile-character-library/proposal.md`, `design.md` (all, especially D1, D6, D7, D8), `specs/` (all), `tasks.md` sections 2 and 3.
- `apps/web/src/lib/engine/base-fields.ts` (slice 1A). Slice 1A's builder may still be finishing; import from its files but do not edit any slice 1 file (`base-fields.ts`, `schema.ts`, `universes.ts`, `turns.ts`, `dice.ts`, `research/*`, `schema-editing.ts`). If an export you need is missing, stop that part and say so.
- `CLAUDE.md` (rules 1-8, Zod 4 gotcha, Next.js 16 notes: read `node_modules/next/dist/docs/` before app code). Existing settings pages under `apps/web/src/app/settings/` for layout and `requireUser()`. `lib/engine/entity-claims.ts`, `lib/engine/membership.ts`, the new-character screen and the character (entity) page under `apps/web/src/app/stories/[storyId]/`.

## Scope

Slice 2: tasks 2.1, 2.3, 2.4, 2.5, 2.6, plus the file edit of 2.2.
- Migration `supabase/migrations/20261126000001_profile_character_library.sql`, RLS in the same file. Add both tables to `supabase/tests/rls_coverage.sql`; do not run it.
- Profile library page under settings, linked from the settings navigation: list, create, edit, delete. The edit form changes the **name** and every base field, and adds/removes images.
- Skip the slice 6 `appearance` prefill if that slice does not exist; say so.

Slice 3: tasks 3.1, 3.2, 3.3, 3.4.
- 3.4 buttons: "Use a character from my library" on the new-character screen of a story, and "Save to my library" on the character page. Both visible to the roles the design allows.
- Add a CLI `apps/web/scripts/copy-story-characters-to-library.ts` that runs the D8 save for given `--owner <user uuid> --story <uuid> --entity <uuid>` (repeatable) or `--entity-name <name>` (repeatable, exact match within the story), with `--dry-run` printing only names, copied keys and skipped keys (never field values). It uses the same function as the server action. Pattern: other scripts in `apps/web/scripts/` (run with `npx tsx --require ./scripts/server-only-shim.cjs`). Do not run it.

## Not in scope

`lib/import/*`, `scripts/run-universe-from-vault.ts`, `scripts/import-reference-images.mjs` (another builder edits `vault-universe.ts`). Hosted Supabase. Slice 1 files.

## Rules

- No genre, universe or media-type conditionals (rule 1). Library `data` holds base keys only; no chakra-like fields. Private sections, `entity_private_fields` and controller-visible fields never copy (D8).
- Every state change in a story writes `entity_history` (rule 3). Owner-only RLS by `(select auth.uid())`; path-bound image rows and folder policies exactly per design.
- Invented names in tests. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`.
- No build, database, SQL execution, migration apply, git, network, real model or agy calls. No restarts. No new npm dependencies (stop and ask if one seems needed). Never read `.env` files.
- Keep each file's existing line endings; report CR/LF counts for files you changed. Tick finished boxes in `tasks.md`.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run` on each new or changed test file, the full `npx vitest run`, and `npm run typecheck`. If failures appear only in slice 1 or `src/lib/import/vault-universe*` files (other builders), paste them and show none are yours. Grep your diff for genre/universe/media conditionals. List the exact SQL objects the migration creates and every UI button added, with its file and the route where the owner finds it.

## Return

Done note: `handoffs/2026-11-26-done-profile-library-slice2.md` — each task with files and lines, check output, skipped items, open questions. If blocked, write it there and stop. Final message 10 lines or fewer.
