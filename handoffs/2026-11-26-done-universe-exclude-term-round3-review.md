# Review: universe --exclude-term, round 3

Reviewer: Claude Opus subagent. Date: 2026-11-26. I made no edits to the files under review. The scratch work is in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r3probe\`. That folder holds:

- `leak.probe.test.ts` and `results.txt`: the leak probes and their output;
- `mutate.mjs` and `mutations.txt`: the mutation runs and their output;
- `vu.ts`: a copy of the module, restored to the original after the mutation runs.

I used `marked`, from the app's node_modules, as the CommonMark/GFM reference renderer.

**Verdict: REQUEST CHANGES.** All 12 items are implemented and the checks pass. Two shapes still leak excluded terms, and one test pins one of those leaks as correct behaviour.

## Ranked findings

Line numbers refer to `apps/web/src/lib/import/vault-universe.ts` (VU) and `vault-universe.test.ts` (VT).

1. **Fix-now (high). A setext heading after an indented code line leaks its section.**
   - **Shape:** `    code`, then `Zorbex tail`, then `---` (or `===`), then the body.
   - **What the filter does:** the code-line handling in `segment` (VU:335-351) absorbs the following paragraph line. Then `open`/`underlineAllowed` (VU:336) rejects the underline. The term line is dropped, but the `---` and the section body are kept.
   - **What CommonMark does:** an indented code block cannot be lazily continued by a paragraph line. marked renders `<h2>Zorbex tail</h2>` (or h1), so the body belongs to the excluded heading's section.
   - **Test:** VT:650 asserts the leaking output `L('---','Kept tail.')`. That expectation must change.
   - **Fix:** end the indented-code unit at the first line indented less than 4 spaces. That line then starts a paragraph that can take a setext underline.
2. **Fix-now (medium). A term split across an opening `%%` or `<!--` comment is not matched in whole-private notes.**
   - **Shape:** `The Zorbex` / `Court %% aside` / `x %%`.
   - **Result:** the line `The Zorbex` survives (probes P3, P3b, P18).
   - **Cause:** opaque units (`opaqueEnd`, VU:291-310) end the paragraph run (VU:506-519).
   - **Scope:** public text is safe, because `extractComments` strips comments first. Private text keeps its comments: P18 ran it through `splitVaultNote` and the filter, and it leaked.
   - **Fix:** in the matching copy, treat the text before the comment opener as part of the paragraph run, or match the run with comments blanked out.
3. **Fix-now (medium). Inline-markup gaps in `stripInline` (VU:215-222).**
   - `[Zorbex](url "title") Court` leaks (P5a): the link-target regex does not allow whitespace or a title inside the parentheses.
   - `[Zorbex][ref] Court` leaks (P5b): the result becomes `Zorbexref`.
   - `Zorbex<br>Court`, `<br/>` and `</p><p>` leak (P6a-c): tags are removed with no space left behind (VU:217), so the words fuse. Replace tags with a space, or add a second variant that does.
4. **Fix-now (low-medium). An ordered marker that cannot interrupt a paragraph is treated as a list item.**
   - **Shape:** `The Zorbex` / `2. Court here`.
   - **Result:** this leaks (P15a).
   - **Why:** in CommonMark only a list starting at `1.` can interrupt a paragraph. marked renders one `<p>`.
   - **Where:** `isListItem` (VU:278) and the paragraph-run break in the filter.
   - **Related:** `The Zorbex` / `-` / `Court` (P15b) also leaks. An empty `-` is a setext underline here, so the line is a heading. Not checked against marked.
5. **Fix-now (low). Invisible format characters other than the stripped set break matching.**
   - **Characters that leak:** LRM, RLM, LRE, RLO, LRI, PDI, U+034F CGJ, U+FE0F VS16, U+180E MVS and U+2063 (P4). For example, `Zor\u200Ebex` leaks.
   - **Where:** the `prep` strip set (VU:211).
   - **Fix:** strip `\p{Cf}`, the variation selectors and U+034F. Keep ZWNJ handling as it is; it is already fine.
6. **Fix-now (low). The named-entity table is incomplete (VU:195-198).**
   - `&ZeroWidthSpace;`, `&NonBreakingSpace;` and `&numsp;` all leak (P7a, b, d).
   - Numeric entities such as `&#8209;` are fine.
7. **Owner-decision (low). Blank-line collapse inside kept text.**
   - **What happens:** `\n{3,}` at VU:523 collapses runs of blank lines anywhere, including inside a kept fence. In P20, a fence with two blank lines inside came out with one.
   - **Effect:** output is still an ordered subsequence of the input. It does not meet a strict reading of "only blank lines trimmed at the ends".
8. **Owner-decision (low). Matching does not ignore accents.**
   - `Zörbex` does not match `Zorbex`, and `Jose` does not match `José` (P8). An i with a combining dot above does not match either (P9e).
   - U+2212 minus and U+2015 horizontal bar are not separators (P10c, d). Decision 12 names only U+2010-2014.
9. **Test gap (low, fix-now). The `!isThematic` guard in `isListItem` (VU:278) is not caught by any test.**
   - Removing it fails nothing (mutation M2).
   - This is most likely because `segment` already gives a thematic break its own unit (VU:333), so the guard is redundant there.
   - **Fix:** add a test the guard would fail without, or drop the guard as dead code.

Pre-existing, not a defect: VU:687 has an error string that mentions "NarutoLarp schema". It is a message, not a branch.

## Q1: fixes and decisions, file:line

| # | Implementation (VU) | Test (VT) | Matches brief? |
|---|---|---|---|
| F1 setext | `open` flag :317, :334; `underlineAllowed` :336; :351 | :645 | Yes as worded. Wrong for code then paragraph (finding 1) |
| F2 thematic | THEMATIC :269; isListItem :278; segment :333; filter :505, :517 | :655 | Yes |
| F3 ATX before opaque | segment :323-331 | :662 | Yes |
| F4 pipe-less tables | :455-462; isDelimiterRow/endsTable :282-284 | :668 | Yes |
| F5 quote strip | QUOTE_START/QUOTE_MARK :270-271; variants :388-398 (unquoted :390); lazy lines via isPlain :475, :513 | :674 | Yes. Its `not.toMatch` assertion at :678 is weak |
| F6 stripInline | :215-222; entities :195-198 | :681 | Yes. Gaps listed in findings 3 and 6 |
| F7 blank-only trim | :523 | :691 | Yes. Internal collapse (finding 7) |
| F8 hasWordChar | :225; resolveTerms :232-235; parser :666-669 | :697 | Yes |
| F9 BOM | prep :211 | :707 | Yes |
| D10 fences | FENCE_OPEN :274; backtick-info rule :295; close regex :297 | :712 | Yes |
| D11 unpaired `%%` | :303 | :722 | Yes, pinned |
| D12 hyphen family and İ/ı | termWords :224; separator :262; prep :213 | :727 | Yes |

Fuzz test: VT:740 runs 400 cases with seed 12345 and checks two things: no output line contains the term, and output is a subsequence of the input. Its random mixes never generate the shapes behind findings 1-6.

## Q2: privacy probes

The probes cover case, wide forms, em and en dash, BOM, nested quotes with emphasis, tables, setext, fences, comments on heading lines, pipe-less tables, lazy quote and list lines, and quote headings. Every probe outside findings 1-6 and 8 returned `ok`.

The parser rejects invisible-only and symbol-only terms such as `\u200E\u200E\u200E` and `!!!`. The filter throws on an LRM-only term. A term of `\uFE0F\uFE0F\uFE0Fa` is accepted, which is harmless.

## Q3: subsequence

Yes, output is an ordered subsequence of the input lines. The trim at the ends removes blank lines only (VU:523). The exception is that internal runs of three or more newlines are also collapsed (finding 7).

## Q4: mutation testing

I mutated the scratch copy, ran the round 3 describe block (13 tests), then restored the copy.

| Mutation | Failing tests |
|---|---|
| M1 F1: drop `!open` from underlineAllowed | finding 1 test (:645) |
| M2 F2: drop `!isThematic` from isListItem | **none (survives)** |
| M3 F3: ATX check only when no opaque unit | finding 3 test (:662) |
| M4 F4: table run needs a leading pipe | finding 4 test (:668) |
| M5 F5: unquoted variant = raw | finding 5 test (:674) |
| M6 F6: skip stripInline | finding 6 test (:681) |
| M7 F7: `.trim()` | finding 7 (:691), decision 10 (:712), fuzz (:740) |
| M8 F8: skip hasWordChar (filter and parser) | finding 8 test (:697) |
| M9 F9: remove FEFF from prep | finding 9 test (:707) |
| M10 D10: drop the backtick-info rule | decision 10 test (:712) |
| M10b D10: fence indent `[ \t]*` | decision 10 test (:712) |
| M12 D12: text separator without U+2010-2014 / term split on whitespace only / no İ/ı fold | decision 12 test (:727), each separately |

13 of 14 mutants are killed. The tests are meaningful, except for M2 (finding 9).

## Q5: engine rule 1

There are no genre, universe or media conditionals in the filter or the parser.

## Q6: checks (from apps/web, PowerShell)

| Check | Output |
|---|---|
| `npx vitest run src/lib/import/vault-universe.test.ts` | Test Files 1 passed (1); Tests 81 passed (81); exit 0 |
| `npm run typecheck` | `tsc --noEmit`, exit 0, no output |
| CR/LF, vault-universe.ts | 708/708, no bare LF |
| CR/LF, vault-universe.test.ts | 764/764, no bare LF |

These match the builder's done note.

## Skipped

- I ran no full-suite vitest; the brief asked only for the file run.
- P15b and P16 (`The Zorbex` / `| Court`) were not checked against marked. P16 is probably low risk and is left out of the findings.
