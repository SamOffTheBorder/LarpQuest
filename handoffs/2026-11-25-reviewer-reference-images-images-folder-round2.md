# Handoff: re-review reference images `--images`, round 2 fixes

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Round 1 review: `handoffs/2026-11-25-done-reference-images-images-folder-review.md`.
- Fix brief: `handoffs/2026-11-25-builder-reference-images-images-folder-fixes.md`. It holds the Manager's decisions; judge against them.
- Fix done note: `handoffs/2026-11-25-done-reference-images-images-folder-fixes.md`.
- Code: `apps/web/scripts/import-reference-images.mjs` (CRLF), `apps/web/scripts/import-reference-images.d.mts` and `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Standard

- A reference never uploads, or plans, a different file from the one it names.
- When two files could match, the image is skipped and logged as ambiguous. This holds with and without `--images`.
- Containment rules 1-3 from round 1 still hold.
- The Secret-section checks and their order are unchanged.
- The dry run prints no note text.

## Questions

1. **The suffix match (`findBySuffix`).** Probe it with synthetic temp folders:
   - Does it match whole path segments only? `obin/portrait.png` must not match `Tobin/portrait.png`.
   - Is the comparison case-insensitive on both the folder part and the file part?
   - What happens with a reference that holds `..`, `./`, a leading `/`, backslashes, `%20`, or a trailing `|alias` or `#heading` in a wikilink?
   - Does "longest suffix wins" ever pick one file when two files share that longest suffix? It must skip.
   - Does a bare name that matches exactly one file still work?
   - Compare behaviour without `--images` against round 1: what changed, and could a reference that worked before now be skipped wrongly?
2. **Logging.** The done note says an ambiguous skip logs the full reference text. A reference comes from a note line. Could it carry text the Secret checks are meant to hide, or anything more than a path? It must not, if the reference is taken only after the Secret cut. Also confirm that `rel` never prints an absolute path or a path outside the searched folder.
3. **Fix 2.** The changed assertion now expects "not found in the folder". Confirm from the code that a symlinked file is never indexed. If your machine allows symlinks, run that test without the skip.
4. **Fix 3, the junction test.** Confirm it runs here rather than skipping, and that it checks both "not uploaded" and "not planned".
5. **Fix 4, `--images=x`.** Confirm the message and exit code 2. Confirm that `--images` with no value, or followed by another flag, still fails as before.
6. **Other effects.** Did anything change outside the four fixes? Read the whole diff area. You cannot use git, so compare against the round 1 review's line references.
7. Re-run `npx vitest run src/lib/engine/import-reference-images.test.ts` and `npm run typecheck` from `apps/web` in PowerShell. Confirm the `.mjs` is still all CRLF, by byte count.

## Rules

- Never open `HunterXHunterLarp/` or any vault, and never read a Secret section. Use synthetic temp fixtures only.
- No `--apply`, uploads, database, build, git (not even read-only git), network, real model or agy calls. Do not restart any process.
- Review only; do not edit the files under review. Probes go in your own temp folder.

## Return

Write the review at `handoffs/2026-11-25-done-reference-images-images-folder-round2-review.md`. It holds:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.
