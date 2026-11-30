# Handoff: review universe --exclude-term, round 3

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-universe-exclude-term-round3.md`.
- Done note: `handoffs/2026-11-26-done-universe-exclude-term-round3.md`.
- Prior review whose findings round 3 fixes: the round 2 review done note the brief names.

## Files

`apps/web/src/lib/import/vault-universe.ts` (the exclude-term filter and arg parsing) and `vault-universe.test.ts`.

## Questions

1. Is each of fixes 1-9 and decisions 10-12 implemented as the brief words it? Give file:line for each.
2. Privacy is the point of this filter: can any line containing an excluded term (any case, accents, hyphen family, İ/ı, BOM, inside quotes, tables, setext headings, comments, fences, inline markup) still reach output? Write scratch probes in your temp directory (not the repo) and try to break it.
3. Does output stay an ordered subsequence of input lines, with only blank lines trimmed at the ends?
4. Are the new tests meaningful (would they fail if the fix were removed)? Pick at least three fixes, mutate in a scratch copy or reason precisely, and say which tests catch it. Restore anything you change; leave the repo files as you found them.
5. Engine rule 1: no genre, universe or media conditionals.
6. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Report CR/LF counts for both files.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`. No build, database, SQL, git, network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-universe-exclude-term-round3-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
