# Handoff: profile library slice 1A, review fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review: `handoffs/2026-11-26-done-profile-library-slice1a-review.md` (all findings).
- Slice 1A brief and done note: `handoffs/2026-11-26-builder-profile-library-slice1a.md`, `handoffs/2026-11-26-done-profile-library-slice1a.md`.
- `openspec/changes/profile-character-library/` design.md, specs/, tasks.md section 1.

## Fixes (Manager decisions; the owner delegated open questions)

1. Add the old-version test task 1.3 requires: a story pinned to an older universe version resolves that version's schema, for turns and dice (mocked), not only `universes.test.ts`.
2. Tighten the 1.3a scan in `base-fields.test.ts` so `.select(CONST)` and similar indirect forms are caught. Align the allow-list with the spec, or, if the loader module must be allowed, record that deviation in the change's design.md (short note, dated).
3. Decision for finding 3: when a universe schema (curated or copied) defines a base key itself, its label, description and required flag win; the base definition only fills keys the schema lacks, and type must still match the base (keep the existing collision rule for type). Apply in `createUniverse` and `publishUniverseVersion` merge paths and test both. Note it in design.md.
4. `schema-actions.ts:138`: pass the schema to `schemaEditWarnings` so the base-key warning shows in the app. Test it.
5. Lows: allow a label-only edit on a stored base field whose type differs from the base (block only type changes) in `schema-editing.ts`; make merge-notes show a short "draft does not parse" note instead of nothing. Test both.

Each fix gets a test that fails without it.

## Not in scope

`src/lib/import/*` (another builder is editing `vault-universe.ts`, which may not compile right now), slice 2/3 files (`lib/profile/*`, settings library pages, the new migration, `scripts/copy-story-characters-to-library.ts`), the character_like toggle UI.

## Rules

- No genre, universe or media conditionals (rule 1). Invented names in tests.
- Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`.
- No build, database, SQL, git (including read-only `git diff`), network, real model or agy calls. No restarts. Never read `.env` files.
- Keep each file's line endings; report CR/LF counts.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run` on each changed test file and `npm run typecheck`. If typecheck fails only in `src/lib/import/vault-universe*` or `src/lib/profile/*` (other builders), paste it and show none of the errors are in your files.

## Return

Done note: `handoffs/2026-11-26-done-profile-library-slice1a-fixes.md` — each fix with files and lines, check output, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
