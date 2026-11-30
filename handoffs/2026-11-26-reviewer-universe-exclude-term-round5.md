# Handoff: review universe --exclude-term, round 5 (FINAL round)

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet subagent. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

The owner ruled this the last round. There is no round 6. Only a real leak justifies a fix: a whole excluded term, written in ordinary prose a note author would plausibly type, survives into the output. Everything else (exotic Unicode, contrived markup, surviving mutants) goes in the done note as accepted residual risk.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-universe-exclude-term-round5.md`.
- Done note: `handoffs/2026-11-26-done-universe-exclude-term-round5.md`.
- Prior review: `handoffs/2026-11-26-done-universe-exclude-term-round4-review.md` and its probe folder (copy probes, do not edit in place).

## Files

`apps/web/src/lib/import/vault-universe.ts`, `vault-universe.test.ts`.

## Questions

1. Are R1-R5 implemented as the brief says? Cite file:line. Re-run the round 4 probes and report each.
2. Any whole-term leak in ordinary prose (plain sentences, bullets, headings, tables, links, bold or italic, common entities, a comment in a line)? Each one is fix-now; give the smallest patch.
3. Kept text is never altered: the output is still an exact ordered subsequence of input lines, with only end blanks trimmed.
4. Over-removal: do the new variants (unknown entities removed or as a space, comment marks removed) drop ordinary lines that hold no term? Give examples, if any.
5. The builder ran tests under bash and did no mutation rerun. Re-run in PowerShell and spot-mutate R1-R4 once each.
6. Engine rule 1 grep. CR/LF counts (both files CRLF).
7. From `apps/web` in PowerShell: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`, real output.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/`, a vault or `storyforge-import.json`; never run the importer. No build, database, git (including read-only), network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-universe-exclude-term-round5-review.md`: findings split into "fix-now (real prose leak)" and "accepted residual risk", check output, then APPROVE or REQUEST CHANGES (REQUEST CHANGES only for fix-now items). Final message 10 lines or fewer.
