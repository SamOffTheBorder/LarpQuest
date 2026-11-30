# Done: universe importer `--exclude-term`, round 2 fixes

Builder: Claude Sonnet subagent. Date: 2026-11-26. Brief: `handoffs/2026-11-26-builder-universe-exclude-term-fixes.md`.

## Marked Lexer

Not used. I wrote my own line scanner (`segment()`), so block boundaries are decided on original lines and output stays a line subsequence of the input.

## Fixes

All in `apps/web/src/lib/import/vault-universe.ts` unless noted. Line numbers are from the final file.

- Finding 1 (explicit front matter): `filterExcludedTerms(text, terms, { frontMatter, exactTerms })` at :317; front matter only read when the flag is set (:347). `splitVaultNote` returns `privateHasFrontMatter` (:67, :173, :187), true only for a wholly private note with closed front matter. `scanVault` passes `false` for public text and `split.privateHasFrontMatter` for private text (:493). Unclosed front matter uses body rules. Tests: "does not read front matter...", "uses body rules for unclosed front matter", "passes front matter true to private text only when...", plus the block/group tests.
- Findings 2, 4, 5, 6 (block boundaries): `segment()` at :269 builds blank, opaque (``` / `~~~` fences, multi-line `%%` comments), heading (ATX and setext; a setext underline is accepted only when the previous unit is not text) and text units. Lazy list lines attach to their item; a matching paragraph takes its attached list items or table rows up to the next blank line or heading.
- Finding 3 (normalisation): `prep` does NFKC, strips U+00AD, U+200B-U+200D, U+2060, maps the four apostrophes to `'`. Each block is tested as-is and with `[*~=]` removed (:333). Term words join with a whitespace pattern.
- Finding 7 (front matter groups): grouped by top-level key; one matching line drops the whole group, including block scalars and lists; an emptied block is removed.
- Finding 9: `_` is not a word character; `_` and `%20` are separators.
- Finding 10: `resolveTerms` (:202) dedupes after normalisation (normal case-insensitive, exact case-sensitive); a term in both lists keeps the normal one and the dry run prints one note line.
- Finding 15: the subset test checks whole-line subsequence.
- Manager decisions: `--exclude-term-exact` parsed at :593 (repeatable, min 3 characters, error text names the flag), case-sensitive, `-` not a separator, dry run marks `(exact)`. For normal terms `-` is a separator. No plural matching; usage text says plurals are extra terms. A matching table header row drops the whole table.
- `apps/web/scripts/run-universe-from-vault.ts`: usage line gains `--exclude-term-exact`, doc comment notes plurals and exact semantics, `scanVault` receives `excludeTermsExact`.
- Tests: `vault-universe.test.ts`, `describe('--exclude-term filtering')` from :359 replaced and extended (68 tests in the file).

## Name swaps (Finding 8)

- `Tolmen` to `Zorbexen`, `Tolme` to `Zorbex` (the word-boundary pair and other uses).
- `Collectors' Table` to `Tanners' Guild` (inside the replaced block; no occurrences remain).
- `03 World` to `03 Lands` (16 occurrences, folder prefix).
- Forced assertion change: the front matter `tags:` case now expects the whole `tags:` group to be dropped (Finding 7), where round 1 dropped only the matching line.
- Other round 1 assertions were kept, with reworded fixtures only where the new block structure required it.

## Checks (from `apps/web`, PowerShell)

- `npx vitest run src/lib/import/vault-universe.test.ts`: 1 file passed, 68 tests passed.
- `npx vitest run src/lib/import`: 24 files passed, 376 tests passed.
- `npm run typecheck`: `tsc --noEmit` clean, exit 0.
- Line endings (CR / LF / bare LF): `vault-universe.ts` 634/634/0; `run-universe-from-vault.ts` 52/52/0; `vault-universe.test.ts` 637/637/0 (it was briefly LF after my splice and was converted back to CRLF before this count).

## Skipped / not verified

- I did not run the new tests against the round 1 code, so "each test fails on round 1" is not demonstrated; git was off limits, so I could not restore it.
- No importer run against a real folder; only synthetic fixtures.

## Open decisions

- A setext underline directly after a text line is treated as part of that paragraph, not a heading (the choice that avoids misreading a `---` rule pair); a setext heading is recognised only after a blank line, heading or opaque block. The brief did not settle this.
- A term in both lists is reported once in the dry run as a normal term.
