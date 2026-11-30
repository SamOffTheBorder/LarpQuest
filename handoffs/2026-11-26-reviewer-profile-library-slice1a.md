# Handoff: review profile character library slice 1A

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet subagent. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-profile-library-slice1a.md`.
- Done note: `handoffs/2026-11-26-done-profile-library-slice1a.md`.
- Spec: `openspec/changes/profile-character-library/` (design.md, specs/, tasks.md section 1).
- `CLAUDE.md` rules 1-8.

## Files

Every file the done note lists, including `lib/engine/base-fields.ts` and the new `lib/engine/universe-version-loader.ts` (re-exported from `universes.ts`).

## Questions

1. Does each ticked task (1.1, 1.2, 1.3, 1.3a, 1.4, 1.7) meet the spec and its scenarios? Cite file:line.
2. Base fields: universal only, no chakra-like or genre fields; merge with universe schema is deterministic; collisions handled per design.
3. The loader deviation (new module, re-export, changed read-error message "Failed to read universe version"): is it sound, does any caller or test depend on the old message, and is there exactly one schema loader path for turns, dice and schema views?
4. Old-version stories: does a story pinned to an older universe version still resolve its own version's schema? The builder says coverage is indirect; add a probe in your temp directory if needed and say whether a direct test is fix-now.
5. Engine rule 1: grep the diff for genre, universe-name or media-type conditionals.
6. Unwired items (character_like toggle UI, schema argument in schema-actions.ts): are these in 1A scope per the brief, or legitimately later?
7. Re-run from `apps/web` in PowerShell: `npx vitest run` on the changed test files and `npm run typecheck`. Other builders are editing `src/lib/import/vault-universe*` and profile-library slice 2/3 files right now; failures only there are not 1A's, note them.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. No build, database, git, network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-profile-library-slice1a-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
