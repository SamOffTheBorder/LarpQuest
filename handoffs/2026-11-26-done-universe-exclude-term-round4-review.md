# Done note: universe --exclude-term, round 4 review

**By:** Reviewer, Claude Opus subagent  **Date:** 2026-11-26  **Handoff:** `handoffs/2026-11-26-reviewer-universe-exclude-term-round4.md`

## Result

Done. **Verdict: REQUEST CHANGES.** All 10 fixes are in place and every round 3 leak is closed. Four new leak shapes were found in private text: inline `%%…%%` comments, named entities that are not decoded, invisible letters, and a `>` inside a tag attribute. There are also some test gaps (mutation survivors).

## What was done

- Copied the module and the test file to the scratch folder `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r4probe\`. The copy `vu.orig.ts` is byte-identical to VU:191-568 after normalising CRLF.
- Re-ran the round 3 probes (`leak.probe.test.ts` → `results.txt`).
- Ran the new probes with `marked` from the app's node_modules (`new.probe.test.ts` → `results-new.txt`).
- Ran 35 mutations (`mutate.mjs` → `mutations.txt`).
- The repo files were not edited. No git, build, database, network or model calls were made.

## Q1: fixes 1-10 against the brief (VU = `apps/web/src/lib/import/vault-universe.ts`)

| Fix | Location | Status |
|---|---|---|
| 1. Indented code ends at the first line indented less than 4; setext allowed after it | VU:347, VU:353, VU:364 | Done |
| 2. Term split across a comment opener | `commentChain` VU:453-461, `hitsThroughComments` VU:463-468, used at VU:476 and VU:557 | Done for multi-line comments; single-line inline `%%x%%` still leaks (R1) |
| 3. Link titles, reference links, tag → space | `stripInline` VU:218-226 (VU:224, 225, 220); spaced variant VU:411 | Done; one gap: `>` inside a quoted attribute (R4) |
| 4. Non-1 ordered marker and empty bullet do not interrupt | `isWeakItem` VU:284-287, `continuesRun` VU:292, VU:355, VU:406, VU:556 | Done |
| 5. Cf, VS, U+034F, U+180E stripped | `prep` VU:213 | Done; Hangul fillers and `\p{Me}` are not covered (R3) |
| 6. Entity table | VU:195-199 | Done for the listed set; other HTML5 space and invisible entities missing (R2) |
| 7. No blank-run collapse; trim at the two ends only | VU:566 | Done |
| 8. NFD and drop Mn; U+2212 and U+2015 | VU:214, VU:228, VU:266 | Done |
| 9. `!isThematic` guard | VU:282 | Kept, and its test fails without it (Q4) |
| 10. Fuzz shapes for findings 1-6 and 8 | VT fuzz tests (seeds 777 and 4242) | Done; they kill several mutants |

**Round 3 probes re-run.** All are now ok:

- P1, P2 (fix 1).
- P3, P3b, P18 (fix 2).
- Every P4 character (fix 5).
- P5a, P5b (fix 3).
- P6a-c, P7a, P7b, P7d (fix 6).
- P8a, P8b, P9e, P10c, P10d (fix 8).
- P15a (fix 4).
- P20 now keeps the blank run inside the fence (fix 7).
- P19: invisible-only terms now raise "needs a term of at least 3 characters". This is fine.

Still flagged LEAK by the substring check, but not leaks under CommonMark (checked with `marked`):

- P14d: two separate paragraphs.
- P15b: `The Zorbex`/`-`/`Court` is a setext h2 followed by a separate paragraph.
- P16: renders as `The Zorbex\n| Court`, so the `|` sits between the words.

## Q2: new probes (`results-new.txt`)

These are clean: indented code then setext (A1-A8), link titles and reference links (C1-C11, C14), `<br>`, `<wbr>`, `<span>`, `<b>` and `<br\n/>` (D1-D5), non-1 ordered markers and empty items (E1-E13), and accents (H1-H7).

- E3, E8 and E12 match the term `Zorbex 2`, but `marked` shows a nested or new `<ol start=2>`, so they are separate blocks and not leaks.
- C13, C15 and C12 are not leaks. In each, the rendered text never holds the term as contiguous words (C12 renders "alias Court").

## Ranked findings

**R1 (fix-now, medium): an inline single-line `%%…%%` comment splits a term in private text.** Private text keeps its comments, so this is a leak.

- `The Zorbex %%x%%`/`Court` (term `Zorbex Court`) comes back verbatim. So does `Zor%%x%%bex line` (term `Zorbex`).
- Confirmed through `splitVaultNote` on a whole-private note (P-inline-private).
- Public text is safe, because `extractComments` removes the comment first.
- Cause: `stripInline` (VU:218-226) removes `<!--…-->` but not `%%…%%`. `commentChain` (VU:460) only runs when there is a multi-line comment unit.
- Fix: in `stripInline`, also replace `/%%[^\n]*?%%/gu`. The two variants already supply both the '' and the ' ' fill. Add tests for both shapes.

**R2 (fix-now, low): named entities that HTML decodes are missing from `NAMED_ENTITIES` (VU:195-199).** Each of these leaks:

- Spaces: `&MediumSpace;`, `&ThickSpace;`, `&ThinSpace;`, `&VeryThinSpace;`, `&emsp13;`, `&emsp14;`, `&Tab;`, `&NewLine;`.
- Invisible characters: `&NoBreak;`, `&ic;`, `&it;`, `&af;`, `&InvisibleTimes;`, `&InvisibleComma;`, `&ApplyFunction;`, `&lrm;`, `&rlm;`.
- Separators: `&horbar;`, `&minus;`, `&lowbar;`, `&dash;`.

Note that `marked` leaves entities literal in its output, but browsers and Obsidian decode them. The safest fix is to decode the full HTML5 entity set. A new npm dependency needs the owner's OK; without one, add these names explicitly.

**R3 (fix-now, low): invisible letters and enclosing marks are not stripped in `prep` (VU:213).**

- Hangul fillers U+115F, U+1160, U+3164 and U+FFA0 (`\p{Lo}`, default-ignorable) leak.
- U+20DD (`\p{Me}`) leaks.
- Fix: add `\p{Default_Ignorable_Code_Point}` and `\p{Me}` to the strip class. Keep ZWNJ handling as the brief requires; `\p{Cf}` already removes ZWNJ anyway.
- Owner-decision: U+2800 (braille blank) also leaks. It renders as a visible gap, so treating it as a separator is a choice for the owner.

**R4 (fix-now, low): the tag regex stops at a `>` inside a quoted attribute (VU:220).**

- `Zorbex<img src="a>b">Court` leaks.
- Fix: use `<\/?[A-Za-z](?:[^<>"']|"[^"]*"|'[^']*')*>`.

**R5 (fix-now, low): test gaps. These mutation survivors have no test that kills them (Q5):**

- `F4_weak_empty`: no test for an empty bullet with trailing space (`+  `) after a paragraph line. Probe E7 passes on the real code.
- `F2_cut_empty_only` and `F2_cut_space_only`: neither fill is tested on its own.
- `F2_chain_plain`: no weak list item inside a comment chain.
- `F4_segment_weak`: VU:355 is untested.
- `F6_quotes` and `F6_dashes`: `&lsquo;`, `&rsquo;`, `&hyphen;`, `&ndash;` and `&mdash;` are untested.
- `F8_sep_term`: no term written with U+2015 or U+2212.
- `F1_code_ignore_open` (VU:347): probably close to equivalent, because `open` is only true after a list, table or quote line, but no test covers it.

Equivalent mutants, so they need no test: `F5_cgj`, `F5_vs`, `F5_vs_sup` and `F5_mvs`. U+034F and the variation selectors are `\p{Mn}`, so the NFD/Mn step drops them; U+180E is `\p{Cf}`.

## Q3: over-matching and the subsequence property

- Folding applies only to the matching copies. Kept text comes back byte-identical, for example `がっこう Zörbex-free José İstanbul ﬁ ＡＢ`, the internal double blank lines, `    code` and `tail ẋ`.
- The term `かっこう` drops a block holding `がっこう`. That is over-matching only, and it never alters kept text.
- Every probe output was an exact ordered subsequence of the input lines (no NOT-SUBSEQ). Only blank lines at the two ends are trimmed (VU:566).

## Q4 and Q5: mutation (`mutations.txt`, 35 mutants)

- Q4: without the guard, the test "keeps a thematic break out of the list-item path (finding 9)" fails. The guard is needed.
- Killed: F1 code_off, code_loop, open_after_code; F2 chain_off, chain_run, chain_opaque; F3 spaced_off, link_title, ref_link; F4 weak_num, unmarked, run_plain; F5 cf_class; F6 spaces, zero, negative, case; F7 collapse (12 tests fail), full_trim; F8 nfd, sep_text.
- Survivors: listed under R5.

## Q6: the old tests changed for finding 7

I read VT:378-445, 505-520 and 550-565. No git diff was allowed, so I judged from the content. Every changed expectation is still an exact `toBe` on the full output, and the only visible difference is that the blank run where the dropped block sat is kept (for example `'Safe.\n\n\nOk.'`). No assertion was loosened to `toContain`, `not.toMatch` or similar. Mutant F7_collapse fails 12 tests, which is consistent with this.

## Q7: engine rule 1

There are no genre, universe or media conditionals. A grep for naruto, hunter, hxh, genre, anime, media and chakra hits only VU:730, which is an error message string (`...must not silently get the NarutoLarp schema`), not a branch.

## Checks

| Check | Result | Output or evidence |
|---|---|---|
| `npx vitest run src/lib/import/vault-universe.test.ts` (PowerShell, apps/web) | pass | `Test Files 1 passed (1)`, `Tests 92 passed (92)`, exit 0 |
| `npm run typecheck` | fail, but not this round's files | 3 errors, exit 2: `src/lib/engine/account-deletion.test.ts(57,63) TS2322`, `src/lib/profile/test-support.ts(41,52) TS2379`, `src/lib/profile/test-support.ts(67,27) TS2379`. None in vault-universe. |
| CR/LF counts | pass | vault-universe.ts CRLF=751, LF=751; vault-universe.test.ts CRLF=897, LF=897 |
| Scratch copy of the test file | pass | 92/92 against an unmutated `vu.ts` |

## Failed or skipped

- No git diff of the old tests was possible, because git was forbidden. Q6 was judged from the current content and the mutation result.
- The importer was not run (forbidden).

## Questions for the owner

- Should U+2800 (braille blank) count as a word separator? (R3)
- May the builder add an HTML5 entity package for R2, or should it use an explicit list? A new npm dependency needs your OK.

## Next

Round 5 builder handoff:

- R1, R2, R3 (excluding U+2800 unless approved) and R4, each with a test that fails without the fix.
- The R5 tests.
- Add the R1, R2 and R3 shapes to the fuzz generators.
