# Handoff: profile character library, slice 1 part A (base fields and schema merge)

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- `openspec/changes/profile-character-library/proposal.md`, `design.md` (all), `specs/` (all), `tasks.md` section 1.
- `CLAUDE.md` (project rules 1-8, Zod 4 gotcha).

## Scope: tasks 1.1, 1.2, 1.3, 1.3a, 1.4, 1.7 exactly as `tasks.md` words them

Part B (tasks 1.5, 1.6, 1.8) is NOT in this job: another builder is editing `apps/web/src/lib/import/vault-universe.ts` right now. Do not touch `lib/import/vault-universe.ts`, `vault-universe.test.ts`, `vault-universe-import.ts`, `scripts/run-universe-from-vault.ts`, or `scripts/import-reference-images.mjs` and its test. If a task in your scope truly needs one of those files, stop that task and say so in the done note.

Tick the boxes for the tasks you finish in `tasks.md`.

## Rules

- No genre, universe or media-type conditionals in engine code (rule 1). `isCharacterLike` uses the `character_like` flag, then the legacy key list, as design D1 says; the legacy list is data, not a branch on a universe.
- Every structured AI output goes through Zod (rule 7); no hardcoded model strings (rule 6). Tests use stubbed model clients only.
- Invented names in tests. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`.
- No build, database, SQL, migration, git, network, real model or agy calls. No restarts. Never read `.env` files.
- Keep each file's existing line endings; report CR/LF counts for files you changed.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run` on each new or changed test file, then the full `npx vitest run`, then `npm run typecheck`. Note: the typecheck may fail in `src/lib/import/vault-universe.ts` because of the other builder's work in progress; if so, paste the errors and show that none are in your files. Grep your diff for genre/universe/media conditionals and report the result.

## Return

Done note: `handoffs/2026-11-26-done-profile-library-slice1a.md` — each task with files and lines, check output, skipped items, open questions. If blocked, write it there and stop. Final message 10 lines or fewer.
