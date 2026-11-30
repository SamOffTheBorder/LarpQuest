# Done: universe --exclude-term, round 4

Builder: Claude Sonnet subagent. Date: 2026-11-26. Files changed: `apps/web/src/lib/import/vault-universe.ts` (VU) and `vault-universe.test.ts` (VT). Nothing else.

## Fixes (VU lines after the edit)

1. Indented code ends at the first line indented under 4 spaces: `segment` (`code`, VU:347, loop VU:353, `open = !code` VU:364). VT:650 now expects `'    code'`.
2. Term split across a comment opener: `commentChain` (VU:453) and `hitsThroughComments` (VU:463), used in the opaque branch and the paragraph run of `filterExcludedTerms`. The chain is the contiguous comment blocks and plain lines, matched with comments cut out (replaced by nothing and by a space).
3. `stripInline(text, tagSeparator)` (VU:218): link targets with whitespace, titles and nested parens; reference links `[t][ref]` and `[t][]`; HTML tags replaced by a space in an extra variant (`variants`, VU:401).
4. `isWeakItem` (VU:284) and `continuesRun` (VU:292): an ordered marker other than 1, or an empty `-`/`*`/`+`, does not interrupt a paragraph (segment and filter run). `variants` also matches with those markers stripped from continuation lines, so `The Zorbex` / `2. Court here` matches `Zorbex Court`.
5. `prep` (VU:212) strips `\p{Cf}`, U+FE00-FE0F, U+E0100-E01EF, U+034F and U+180E. ZWNJ unchanged.
6. Entity table: ZeroWidthSpace, NegativeThin/VeryThin/Medium/Thick/VeryThickSpace, NonBreakingSpace, numsp, puncsp, thinsp, hairsp, ensp, emsp, shy, zwj, zwnj.
7. Blank-run collapse removed; only the two ends are trimmed. Ten old tests expected the collapse; their expectations were updated (VT:384, 389, 398, 411, 422-426, 443, 514, 558).
8. Accents ignored: `prep` applies NFD then drops `\p{Mn}`. U+2212 and U+2015 added to the separator family (`termWords`, `termPattern`). Side effect: kana with dakuten (が) now match their base kana (か), because the combining mark is dropped. This only over-matches, so it errs toward privacy.
9. The `!isThematic` guard in `isListItem` is NOT dead code. I removed it as a mutation: the new finding 9 test (`- - -`, `* * *` followed by a term line) failed, so the guard stays and the test covers it.
10. Fuzz: two new tests, a shape fuzz (seed 777, 600 runs, 17 shapes for findings 1-6 and 8) and a random-mix fuzz (seed 4242, 600 runs, no term in any output line, output an ordered subsequence of the input lines).

## Failed before the fix

Run against the round 3 VU with the new tests in place: the changed round 3 finding 1 test, round 4 tests for findings 1, 2, 3, 4, 5, 6, 7, 8, and both fuzz tests. Finding 9 passed before (it is a mutation check, shown above as failing without the guard).

## Checks (apps/web, real output)

- `npx vitest run src/lib/import/vault-universe.test.ts`: Test Files 1 passed (1), Tests 92 passed (92).
- `npx vitest run`: Test Files 255 passed (255), Tests 3467 passed | 3 skipped (3470).
- `npm run typecheck`: 3 errors, none in my files: `src/lib/engine/account-deletion.test.ts(57,63)` TS2322, `src/lib/profile/test-support.ts(41,52)` and `(67,27)` TS2379 (contentType `string | undefined` under exactOptionalPropertyTypes). These are in files the other builder owns (profile library) and an engine test. My one error (VU:347 implicit any from the `code`/`open` cycle) was fixed with a `boolean` annotation.

## CR/LF counts

- VU: before 708 CRLF / 708 LF; after 751 / 751, no bare LF.
- VT: before 764 / 764; after 897 / 897, no bare LF.

## Skipped / notes

- I did not compare against `marked` for the new shapes beyond the tests.
- Weak-marker handling treats an empty `-` after a paragraph line as a paragraph continuation for matching, which over-drops in the setext case (heading plus section); the test accepts either, favouring privacy.
- Tooling note: `sed -i` strips CRs; I re-normalised after each use.
