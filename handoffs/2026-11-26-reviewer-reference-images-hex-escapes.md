# Handoff: review reference images importer hex escapes

To: Reviewer (Claude Opus subagent). Author: Gravity (Claude Sonnet 4.6 via Antigravity); a Sonnet subagent verified it and made no edits. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-reference-images-hex-escapes.md`.
- Done note: `handoffs/2026-11-26-done-reference-images-hex-escapes.md`.
- Prior approved state: `handoffs/2026-11-26-done-reference-images-round3-review.md`.

## Files

`apps/web/scripts/import-reference-images.mjs` (`escapeControl` and its callers), `.d.mts`, `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Questions

1. Does `escapeControl` emit only `\xNN` / `\uNNNN`, never a named escape, for every character in its set? Is the escaped set unchanged, and are stored paths still never escaped?
2. Can any escaped label still spell "secret" or otherwise pass `mentionsSecret` wrongly? Probe in your temp directory.
3. Did the author change anything outside `escapeControl` and the tests (resolution, ordering, ambiguity, containment, realpath gate, cut rules)? Compare against the prior review's citations.
4. Show the final regex source; confirm no literal invisible characters in it (byte scan).
5. The done note says the test and `.d.mts` are CRLF, not LF as the brief said. Confirm the counts; say whether they were CRLF before this job (the prior review or done notes may record it). No conversion is wanted; just report.
6. The 2 skipped tests: what are they and are they pre-existing?
7. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/engine/import-reference-images.test.ts` and `npm run typecheck`.

## Rules

Review only; do not edit the files under review. Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault; never run the importer on a real folder or with `--apply`. No build, database, git, network or model calls. Never read `.env` files.

## Return

Done note at `handoffs/2026-11-26-done-reference-images-hex-escapes-review.md` — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES. Final message 10 lines or fewer.
