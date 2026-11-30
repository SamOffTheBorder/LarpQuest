# Handoff: review universe --exclude-term, round 4

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet subagent. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-universe-exclude-term-round4.md`.
- Done note: `handoffs/2026-11-26-done-universe-exclude-term-round4.md`.
- Prior review and probes: `handoffs/2026-11-26-done-universe-exclude-term-round3-review.md`; `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r3probe\` (copy, do not edit in place).

## Files

`apps/web/src/lib/import/vault-universe.ts`, `vault-universe.test.ts`.

## Questions

1. Is each of fixes 1-10 implemented as the brief says? Cite file:line; re-run every round 3 probe against the new code and report each result.
2. New leaks: probe again with `marked` (in the app's node_modules) as the CommonMark reference for the new shapes (indented code then setext, comment openers, link titles, reference links, `<br>`, non-1 ordered markers, empty `-`, Cf characters, named space entities, accents). Any line holding a term surviving is fix-now.
3. Over-matching from accent folding (e.g. が matching か): is it confined to matching, never altering kept text? Is the output still an exact ordered subsequence of input lines with only end blanks trimmed?
4. Finding 9: confirm the `!isThematic` guard test fails without the guard (mutation).
5. Mutation-test the new fixes in a scratch copy; list survivors.
6. The 10 old tests changed for finding 7: were their expectations changed only for blank-run collapse, nothing weaker?
7. Engine rule 1: no genre, universe or media conditionals.
8. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck` (other builders' errors in `lib/profile/*` or `account-deletion.test.ts` are not this round's; note them). CR/LF counts.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`; never run the importer. No build, database, git (including read-only), network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-universe-exclude-term-round4-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
