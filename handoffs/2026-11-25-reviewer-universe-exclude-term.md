# Handoff: review universe importer `--exclude-term`

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-25.

## Read

- Brief: `handoffs/2026-11-25-builder-universe-exclude-term.md`.
- Done note: `handoffs/2026-11-25-done-universe-exclude-term.md`.
- Privacy background: `handoffs/2026-11-25-done-universe-from-vault-fixes-2-review.md`.

## Files

- `apps/web/src/lib/import/vault-universe.ts`: `parseVaultUniverseArgs`, `filterExcludedTerms`, `scanVault`, `formatVaultDryRun`.
- `apps/web/scripts/run-universe-from-vault.ts`
- `apps/web/src/lib/import/vault-universe.test.ts`, the `--exclude-term filtering` block.

## Standard

- A block that mentions a given term never reaches public or private canon.
- Blocks that do not mention a term are kept.
- The filter can never bring back, or move between canons, text that the existing split removed.
- The dry run prints counts and paths only, never note text.
- No universe or genre names in engine code (project rule 1).

The real use is dropping invented places and groups from a Hunter x Hunter vault, so under-dropping (an invented name surviving) is the failure that matters most. Over-dropping matters too: one of the planned terms is the common phrase "Open Door".

## Questions

1. **Matching gaps** that would let a mention survive. For each, say whether it matches today and whether it should:
   - a curly apostrophe (`’`) in the note when the command-line term uses a straight one (`'`), or the reverse;
   - a multi-word term with a non-breaking space, a double space, or a line break between its words;
   - a wikilink target spelled with `-`, `_` or `%20` in place of the space;
   - a possessive or plural, such as `Tolme's` (the builder says it matches) or `Lantern Wardens` for the term `Lantern Warden` (it should not, by the word-boundary rule; say whether that is a real gap for the owner's use).

   Mark each gap fix-now or owner-decision, with a recommendation; for example, normalise apostrophes and whitespace before matching.
2. **Block rules.** Fenced code blocks get no special handling. Can a `#` line inside a fence end a heading section early, so the rest of a dropped section survives? Or can it start a false section that over-drops? Also check these:
   - setext headings (`===` or `---` underlines);
   - a matching table header row, which would leave a headless table;
   - a paragraph that runs straight into a list with no blank line between;
   - a list item that has a lazy continuation line with no indent.

   Under-drops are fix-now. Rank the rest.
3. **Front matter continuation.** The builder also drops a matching key's indented or `- ` continuation lines, which the brief did not ask for. Is it correct? Can it eat the next key, or the closing `---`?
4. **Order and isolation.** Confirm the split runs first and the filter runs on `publicText` and `privateText` separately. Confirm the "subset" test really proves no resurrection and no cross-canon move.
5. **Dry run.** Confirm that no note text or dropped line is printed, including in error paths, and that nothing extra is printed when no terms are given.
6. **Test fixtures.** Do the tests use names from the owner's real campaign (for example `Tolme` or `Collectors' Table`)? The repo is public. If they do, mark it fix-now and recommend neutral invented names. The Manager's brief suggested those names, so this is not a builder fault.
7. Re-run the checks: `npx vitest run src/lib/import/vault-universe.test.ts` and `npm run typecheck`, both from `apps/web` in PowerShell. Also confirm all three files are still CRLF, using a byte count.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. Use synthetic temp fixtures only.
- No build, database, git (not even read-only git), network, real model or agy calls.
- Review only; do not edit the files under review. Probes go in your own temp folder.

## Return

Write the review at `handoffs/2026-11-25-done-universe-exclude-term-review.md`. It holds:
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.
