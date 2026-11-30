# Handoff: re-review the profile-character-library spec, round 3

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`.

## Read

- Your round 2 review: `handoffs/2026-11-26-done-profile-character-library-spec-round2-review.md`. Its findings A to J, E, F and the trivia items are the baseline.
- Fix brief: `handoffs/2026-11-26-builder-profile-character-library-spec-round3-fixes.md`. It holds the Manager's decisions for E, F and G, made under the owner's delegation. Judge against them, and do not reopen them unless they cannot work as written.
- Fix done note: `handoffs/2026-11-26-done-profile-character-library-spec-round3-fixes.md`.
- `CLAUDE.md`, rules 1-8.

## Files

- `openspec/changes/profile-character-library/`: all of it.
- `openspec/changes/character-generator/`: `tasks.md` 4.1, 6.4 and 6.5, the character-generation spec, and `proposal.md`.

Read code only to check claims: `apps/web/src/lib/engine/universes.ts`, `turns.ts` (~1630), `dice.ts` (~211), `schema-editing.ts` (~189-216), `entity-claims.ts` (~83), `membership.ts` (~123), `resolution-models.ts`, `apps/web/src/lib/import/campaign-import-config.ts`, `apps/web/src/lib/research/schemas.ts`, `apps/web/src/lib/research/prompts.ts`, `apps/web/src/app/universes/[draftId]/review/section-review.tsx`, and the vault universe import script and its library under `apps/web/scripts/` and `apps/web/src/lib/`.

## Questions

1. For each of A to J, E, F and the two trivia items, say whether it is fixed, partly fixed or not fixed, with file and line.
2. The builder checked only with validate, a heading grep and byte counts. Read D4 and D5 in full, and say whether they agree with the tasks and specs.
3. Search `specs/entity-schema/spec.md`, `specs/account-deletion/`, `specs/account-data-export/` and `proposal.md` for leftover wording that the round 3 fixes made wrong. Examples: the old `backstory` rule, "covers every caller", "Player copy claimed", and `parseEntitySchemaWithBase` as an option for `turns.ts` or `dice.ts`.
4. Check character-generator `proposal.md` and its spec against the F rule: a reserved key goes through the reserved-key route only when the type's field list lacks it, and the panel never shows a second textarea for it. List anything that still contradicts the rule.
5. Time-point flag. The builder could not find the vault import CLI's time-point flag, so the spec says "from the existing time-point flag if the CLI has one, omitted otherwise". Read the script's flag parsing. Name the flag if it exists. If it does not, say whether that wording is acceptable or whether the spec should add a flag.
6. Is the `none` resolution model's config stated exactly as `resolution-models.ts` and the config Zod accept it?
7. Walk through the `--derive-out` round trip on paper against `campaign-import-config.ts`. Does a file written by `--derive-out` parse through `--schema-from-file` unchanged?
8. Fix E: is `InsufficientRoleError` (`membership.ts:123`) the error that `assignEntity` actually throws for a player? Would catching it also hide a different failure?
9. Did any fix add a genre, universe or media conditional to proposed engine code (project rule 1)?
10. Anything new the fixes introduced.
11. From the project root, run `openspec validate profile-character-library` and `openspec validate character-generator`. Confirm line endings by byte count: profile-character-library files are CRLF with 0 bare LF, and the two character-generator files are LF.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/`, any vault or any `storyforge-import.json`.
- No build, database, SQL, `supabase` command, git (not even read-only git), network, real model or agy calls. Do not restart any process. Never read `.env` files.
- Review only; do not edit the files under review.

## Return

Write the review at `handoffs/2026-11-26-done-profile-character-library-spec-round3-review.md`. Include:
- the status table;
- ranked findings with file and line, each marked fix-now or owner-decision;
- the check output;
- APPROVE or REQUEST CHANGES.

Keep your final message to 10 lines or fewer.
