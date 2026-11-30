# Handoff: universe --exclude-term, round 5

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Review to fix: `handoffs/2026-11-26-done-universe-exclude-term-round4-review.md` (all findings, its probe folder).
- Round 4 brief and done note: `handoffs/2026-11-26-builder-universe-exclude-term-round4.md`, `handoffs/2026-11-26-done-universe-exclude-term-round4.md`.

## Files

`apps/web/src/lib/import/vault-universe.ts` and `vault-universe.test.ts`. Nothing else.

## Fixes (Manager decisions; owner delegated; privacy first)

1. R1: inline `%%...%%` and `<!--...-->` comments within a line are removed in the matching copy in both forms (removed with nothing, and replaced by a space), so `Zor%%x%%bex` and `Zorbex%%x%%Court` both match.
2. R2: no new npm dependency. Add the named entities the review lists. In addition, in the matching copy only, any named entity not in the table is tried both as removed and as a space (two variants), so unknown entities can never split a term. Kept text is untouched.
3. R3: `prep` strips the Hangul fillers (U+115F, U+1160, U+3164, U+FFA0), enclosing marks (`\p{Me}`), and the braille blank U+2800 (decided: treat as a gap).
4. R4: tag stripping handles quoted attributes containing `>`.
5. R5: add tests that kill the non-equivalent survivors the review lists (empty-bullet check, each comment-cut fill on its own, `&lsquo;`/`&ndash;`, terms written with U+2015/U+2212). Extend the fuzz generator with the R1-R4 shapes.

Each fix gets a test that fails without it; say which failed first. Output stays an exact ordered subsequence of input lines, only end blanks trimmed.

## Rules

- No genre, universe or media conditionals (rule 1). Invented names only.
- Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`; do not run the importer.
- No build, database, SQL, git (including read-only), network, real model or agy calls. No new npm dependencies. Never read `.env` files.
- Both files are CRLF, no bare LF; keep them that way and report counts.

## Acceptance

From `apps/web` in PowerShell, paste real output: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`. Errors only in `lib/profile/*` or `account-deletion.test.ts` (other builders) are not yours; paste and say so.

## Return

Done note: `handoffs/2026-11-26-done-universe-exclude-term-round5.md` — each fix with function and line, check output, CR/LF counts, skipped items. If blocked, write it there and stop. Final message 10 lines or fewer.
