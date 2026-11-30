# Handoff: re-review universe importer `--exclude-term`, round 2

To: Reviewer (Claude Opus subagent). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Your round 1 review: `handoffs/2026-11-25-done-universe-exclude-term-review.md`. Its probe table is the baseline.
- Fix brief: `handoffs/2026-11-26-builder-universe-exclude-term-fixes.md`. It holds the Manager's decisions (items 9-12); judge against them.
- Fix done note: `handoffs/2026-11-26-done-universe-exclude-term-fixes.md`.
- `CLAUDE.md`, rule 1.

## Files

- `apps/web/src/lib/import/vault-universe.ts`: `segment`, `prep`, `resolveTerms`, `filterExcludedTerms`, `splitVaultNote` (`privateHasFrontMatter`), `scanVault` and `parseVaultUniverseArgs`.
- `apps/web/scripts/run-universe-from-vault.ts`.
- `apps/web/src/lib/import/vault-universe.test.ts`.

## Standard

- The filter is subtractive: output is always a line subsequence of the input, made of original lines.
- No term leaks in any note shape Obsidian renders as Markdown. Judge block boundaries by CommonMark as Obsidian renders it. A leak is fix-now. An over-drop is a note unless it is large or common.
- The secret split, GM front matter and `gm-private` handling are unchanged and still run before the filter.
- The dry run prints no note text and no dropped lines.
- No genre or universe names in code (rule 1). Tests use invented names only.

## Questions

1. **Round 1 probes.** Re-run every probe in your round 1 table against the new code, plus any new shape you think of. Report each one as fixed, still leaking or over-dropping. The builder could not show that each new test fails on round 1 code, so your probe results are the evidence.
2. **Setext headings.** The builder accepts a setext underline only when the unit before it is not text. It treats an underline directly after a text line as part of that paragraph, to avoid misreading a `---` rule. Check this against CommonMark: does a matching setext heading after a text line still drop its section? Does a non-matching setext heading still end a dropped section? Do `===` and `---` behave differently? Check also a `| --- |` table delimiter and a `---` thematic break after a blank line. Say whether the choice leaks; if it does, say what the rule should be.
3. **Front matter.** The explicit flag: public text always `false`; private text `true` only when it starts with the note's own closed front matter. Check the four shapes from round 1, including unclosed front matter. Check top-level-key grouping, block scalars, lists and an emptied block.
4. **Normalisation and separators.** NFKC, the stripped characters, the apostrophe map, whitespace joins (NBSP, tab, double space, line break), the `[*~=]`-stripped copy, `_` and `%20` as separators, and `-` as a separator for normal terms only.
5. **`--exclude-term-exact`.** Case-sensitive; `-` is not a separator; repeatable with the same length rule; dedupe; a term in both lists keeps the normal one with one note line; the dry run marks `(exact)`; the usage line and the parser error name the flag.
6. **Performance.** Do the term patterns backtrack badly? Time a note with one 50,000-character line, and one with 5,000 short lines, with several multi-word terms. Report the times.
7. **Tests.** Would each new test fail if its behaviour broke? Is the subset test a whole-line subsequence check? The `tags:` assertion change follows finding 7 and is expected. Are any other assertions weakened beyond fixture rewording?
8. Re-run from `apps/web` in PowerShell:
   - `npx vitest run src/lib/import/vault-universe.test.ts`
   - `npx vitest run src/lib/import`
   - `npm run typecheck`

   Confirm all three files are CRLF with 0 bare LF, by byte count.

## Probes

You may write probes as a temporary test file next to the test under review, for example `apps/web/src/lib/import/vault-universe.probe.test.ts`. When done, move it into your scratchpad directory rather than deleting it, and list the moved path in your review. Use only synthetic fixtures with invented names.

## Rules

- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. Do not run the importer against a real folder.
- No build, database, SQL, `supabase` command, git (not even read-only git), network, real model or agy calls. Do not restart any process.
- Review only; do not edit the files under review.

## Return

Write the review at `handoffs/2026-11-26-done-universe-exclude-term-round2-review.md`. It holds:
- the probe table with results;
- ranked findings, each with file and line, and each marked fix-now or owner-decision;
- APPROVE or REQUEST CHANGES.

Keep your final message to 10 lines or fewer.
