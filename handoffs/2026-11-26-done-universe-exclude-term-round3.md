# Done: universe --exclude-term round 3

Files: `apps/web/src/lib/import/vault-universe.ts` (filter and arg parsing), `apps/web/src/lib/import/vault-universe.test.ts` (new `describe('--exclude-term filtering, round 3')`, 13 tests). Nothing else touched.

## Fixes (all in vault-universe.ts, located by name; line numbers shift)
1. Setext: `segment()` `open` flag; underline accepted only after a paragraph line (not after thematic, quote, list-marker, code or blank).
2. `THEMATIC` regex and `isThematic`, tested before list items; a thematic line is its own unit.
3. ATX heading checked before `opaqueEnd`; a comment opening on a heading line is swallowed into that heading unit.
4. Tables without leading pipe: header branch plus `isDelimiterRow`/`endsTable`, run until blank or another block.
5. `QUOTE_START`/`QUOTE_MARK`; `variants` matches quote-stripped text, lazy lines included.
6. `stripInline` matching copy (entities, escapes, code ticks, wikilinks and aliases, link targets, tags, comments).
7. Final trim is blank-line-only; output remains a subsequence of the input lines.
8. `hasWordChar` check in `resolveTerms` and `parseVaultUniverseArgs`; error "no letter or digit".
9. U+FEFF added to `prep` strip set.
10. `FENCE_OPEN` (0-3 spaces indent) and backtick-in-info rule in `opaqueEnd`.
11. Unpaired `%%` over-drop kept, pinned by test.
12. `termWords(term, exact)` splits normal terms on the hyphen family (U+2010-2014); U+0130/U+0131 fold to `i` in `prep`.
Fuzz test: 400 seeded random mixes; no output line contains the term; output is an ordered subsequence of the input.

## Checks (from apps/web, PowerShell)
- `npx vitest run src/lib/import/vault-universe.test.ts`: Test Files 1 passed (1); Tests 81 passed (81).
- `npx vitest run`: Test Files 251 passed (251); Tests 3399 passed | 3 skipped (3402).
- `npm run typecheck`: tsc --noEmit, exit 0, no output.

## Line endings (CR/LF byte counts)
- vault-universe.ts: before 634/634, after 708/708.
- vault-universe.test.ts: before 637/637, after 764/764.

## Skipped / caveats
- "Each test fails without its fix" was not demonstrated: git is off limits, so no revert comparison. During development 3 of the new tests failed first, then passed after fixes.
- The reviewer probe file was not moved into the repo; its cases were re-expressed in the new tests.
- The older weak `not.toBe` assertions were replaced with an exact `toBe('---')` for the `---`/`---` front-matter case; no other `not.toBe(` remained.
- Nothing outside scope was touched; no RolldownError appeared.
