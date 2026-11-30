# Handoff: universe importer `--exclude-term`, round 2 fixes

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-26. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

The Opus review asked for changes: `handoffs/2026-11-25-done-universe-exclude-term-review.md`. Read all of it; its probe table lists the exact note shapes that leak. Your round 1 brief and done note are `handoffs/2026-11-25-builder-universe-exclude-term.md` and `handoffs/2026-11-25-done-universe-exclude-term.md`.

The filter must stay subtractive. Output is always a line subsequence of the input; matching may normalise a copy, but output copies the original lines.

## Files

- `apps/web/src/lib/import/vault-universe.ts` (CRLF)
- `apps/web/scripts/run-universe-from-vault.ts` (CRLF)
- `apps/web/src/lib/import/vault-universe.test.ts` (CRLF)

Keep all three CRLF.

## Fix-now (review findings)

1. **Finding 1: no front matter guessing.** Add an explicit parameter, for example `filterExcludedTerms(text, terms, { frontMatter: boolean })`.
   - `scanVault` passes `false` for public text, always.
   - For private text it passes `true` only when that text begins with the note's own closed front matter.
   - Unclosed front matter is filtered with the body rules.
   - Add a test for each of the four shapes in the review.
2. **Findings 2, 4, 5 and 6: block boundaries.**
   - Fenced code (``` and `~~~`) is one opaque block. A multi-line `%%` comment is the same.
   - Setext headings count as headings, both when starting a section and when ending one.
   - Lazy list continuation lines belong to their item.
   - A matching paragraph also drops the list items or table rows attached to it, up to the next blank line or heading.

   You may take the block boundaries from the `marked` Lexer that `stripPrivateSections` already uses, as the review suggests. It is already a dependency. If you do, use it only to find line ranges, then copy the original lines. List items must still be judged one by one.
3. **Finding 3: normalise before matching.**
   - Apply NFKC to both the term and the joined block.
   - Strip U+00AD and the zero-width characters U+200B-U+200D and U+2060.
   - Map `’ ‘ ʼ ′` to `'`.
   - Join the term's words with a whitespace pattern, so NBSP, a tab, a double space or a line break between words all match.
   - Also test a copy with `*`, `~` and `=` removed, so emphasis inside a name still matches.
4. **Finding 7: front matter grouping.** Group by top-level key, as the review describes, and drop the whole group when any line in it matches. Add the block scalar case.
5. **Finding 8: invented names only in tests.** Replace every campaign name in `vault-universe.test.ts` with an invented one: the word-boundary pair at :384-385, the apostrophe term and the folder path at :389-390, and :448. For example, use `Zorbex` against `Zorbexen`, and `Tanners' Guild`. Also rename the older vault-style folder prefix at :64-98 and :292-328. Never use a name you have seen in a handoff or evidence file.
6. **Finding 9.** Remove `_` from the boundary class. Accept `_` and `%20` as separators between a term's words.
7. **Finding 10.** Dedupe terms after normalisation. Normal terms dedupe case-insensitively; exact terms (item 9 below) dedupe case-sensitively. If a term is given in both lists, keep the normal one and print one note line in the dry run.
8. **Finding 15.** The subset test checks whole-line membership, or a line subsequence, not substring containment.

## Manager decisions on the owner-decision findings

9. **Finding 14: add `--exclude-term-exact <text>`.** It is repeatable, with the same length rule as `--exclude-term`. It is case-sensitive, and `-` is not a separator for it. Everything else is the same as normal terms: normalisation, word boundaries, and `_`/`%20`/whitespace separators. The dry run marks exact terms, for example `(exact)`. Add it to the usage line in the runner and in the parser's error text.
10. **Finding 11.** For normal terms, `-` between words is a separator (`[[Brindle-Court]]` matches `Brindle Court`). For exact terms it is not.
11. **Finding 12: no plural matching.** Plurals are passed as extra terms. Make the usage text say so in one short phrase.
12. **Finding 13.** When the header row directly above a `| --- |` delimiter matches, drop the whole table.

## Out of scope

- Do not edit the review, your earlier done note or any other handoff file.
- No genre or universe names in code (project rule 1).
- The secret split, GM front matter and `gm-private` handling stay as they are, and they still run before the filter.
- No new npm dependencies.
- No build, database, SQL, git (including stash and read-only commands), network, real model or agy calls. Do not restart any process.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or any vault. Do not run the importer against a real folder; use synthetic temp fixtures.

## Tests

- Add a test for each probe in the review's table that leaked or over-dropped, using invented names. Each test must fail on the round 1 code.
- Add tests for `--exclude-term-exact`: case-sensitive matching, no `-` separator, dedupe, a term in both lists, and the `(exact)` mark in the dry run.
- Keep the dry run test: it prints no note text and no dropped lines.
- Do not weaken or delete an existing assertion, except for the name swaps in item 5. List each swap in the done note.

## Acceptance checks

From `apps/web`, in PowerShell, run these and paste the real output:
- `npx vitest run src/lib/import/vault-universe.test.ts`
- `npx vitest run src/lib/import`
- `npm run typecheck`

Report the line endings of all three files by byte count, with 0 bare LF.

## Return

Write the done note at `handoffs/2026-11-26-done-universe-exclude-term-fixes.md`. It covers:
- each fix, with file and line;
- whether you used the Lexer;
- the name swaps;
- the check output;
- anything skipped, and any decision this brief did not settle.

If blocked, write the blocker there and stop.
