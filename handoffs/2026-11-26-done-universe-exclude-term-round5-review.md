# Done note: universe --exclude-term, round 5 review (final round)

**By:** Reviewer, Claude Opus subagent  **Date:** 2026-11-26  **Handoff:** `handoffs/2026-11-26-reviewer-universe-exclude-term-round5.md`

## Result

**Verdict: APPROVE.** R1-R5 are implemented as the brief says. No probe found a whole excluded term surviving in ordinary prose. Every output was an exact ordered subsequence of the input lines. Tests and typecheck pass in PowerShell.

## What was done

- Copied the module and the test file to `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r5probe\`. The only changes to the copies were import paths, and the files were read and written as UTF-8. The round 4 probes were copied there too, never run in place.
- Re-ran the round 4 probes (`results.txt`, `results-new.txt`).
- Ran 75 new probes (`r5.probe.test.ts` → `results-r5.txt`): the R1-R4 shapes, 43 ordinary-prose shapes and 11 over-removal cases.
- Ran 16 mutations (`mutate5.mjs` → `mutations5.txt`).
- The repo files were not edited. No git, build, database, network, model or importer calls were made.

## Q1: R1-R5 (VU = `apps/web/src/lib/import/vault-universe.ts`, VT = its test file)

| Fix | Location | Status |
|---|---|---|
| R1 inline comments | `stripInline` VU:226 (`%%…%%`) and VU:227 (`<!--…-->`) are replaced with `tagSeparator`. `FILLS` VU:197 tries both '' and ' '. | Done |
| R2 entities | `NAMED_ENTITIES` VU:198-205 has all 21 names from the review. An unknown name goes to the fill at VU:208, VU:230 and VU:425. Kept text is untouched. | Done |
| R3 invisible characters | The `prep` strip class at VU:220 adds U+115F, U+1160, U+3164, U+FFA0, U+2800 and `\p{Me}`. `GAP_CHARS` (VU:195) are also tried as spaces (VU:420). | Done |
| R4 quoted `>` | Quoted-attribute tag regex at VU:228; the old regex stays as a fallback at VU:229. | Done |
| R5 tests | VT:899-1040 ("round 5" describe), including two fuzz tests (VT:982, VT:1014). | Done |

**Round 4 probes re-run.** Everything is ok except the 9 shapes that round 4 already showed are not leaks under CommonMark: P14d, P15b, P16, C12, C13, C15, E3, E8 and E12. Every R1-R4 shape is now dropped, including the full R2 entity list, unknown entities (`&unknownthing;`, `&Zfoo1;`, `&weird;`) and R4 with both `"` and `'` quotes.

## Findings

### Fix-now (real prose leak)

None. These ordinary shapes are all dropped:

- plain sentences, bullets with lazy lines, ATX and setext headings with their sections, and table rows and table headers;
- wikilinks with an alias or `#heading`, a `%20` URL, a link text, and a task item;
- bold, italic with `_`, `***`, `~~`, `==`, `<b>`, `<br>`, and a `<br>` inside a table cell;
- `&nbsp;`, `&#160;`, `&#x2014;`, `&amp;`, U+00A0, a soft hyphen, and a curly apostrophe;
- upper case, quote lines split across lines, a callout, a numbered list, a code span, indented code, and a fence;
- an escaped `_`, a hard break made with two trailing spaces, `#tag`, a hyphen, an em dash, and front matter `aliases` and `tags` (with `frontMatter: true`);
- `<details>` and `<summary>`, and a comment inside a line, both before and after the term.

### Accepted residual risk

1. **A footnote marker between the words of a multi-word term is kept.** Examples: `Zorbex[^1] Court` and `Zorbex^[aside] Court` with the term `Zorbex Court` (probes O34, O35). Even when rendered, the words are not next to each other ("Zorbex¹ Court"). A single-word term next to a footnote is still caught. If this is ever wanted, a future patch could add `.replace(/\[\^[^\]]*\]|\^\[[^\]]*\]/gu, tagSeparator)` in `stripInline` before the bracket removal.
2. **U+20DD (an enclosing mark) between two words is removed, not turned into a gap.** For example, `Zorbex⃝Court` does not match `Zorbex Court`. This is exotic, and the brief chose removal.
3. **Three mutants survive (test gaps, not leaks):**
   - `R2_listed`: removing the 8 new space entities is equivalent, because the unknown-entity fallback (removed, or replaced by a space) covers them.
   - `X_comment_marks`: removing the builder's extra comment-mark strip at VU:418 fails no test. That code is largely redundant, because a multi-line comment's inner line already matches on its own.
   - `F2_chain_plain`: no test fails when a weak list item is excluded from a comment chain. The builder's done note claims a test for this, but the mutation shows it does not cover the shape. It needs a contrived shape (a numbered `2.` line inside a comment chain in private text).
4. The round 4 non-leaks (the 9 probe shapes listed under Q1) are unchanged.

## Q3: kept text is never altered

All 75 new probes and all round 4 probes produced an exact ordered subsequence of the input lines (zero NOT-SUBSEQ). Only blank lines at the two ends are trimmed (VU:582). Folding, fills and entity decoding apply only to the matching copies.

## Q4: over-removal

None found. These lines were all kept:

- `AT&T and R&D; budget rose 100%.`
- `Use &copy; and &unknown; here.`
- `Zor &foo; bex`, `Zor %%x%% bex` and `Zor <!-- x --> bex` (spaced pieces never join into `Zorbex`)
- `Zorbexian` and `Zorbex1` (word boundary)
- `The Zorbe` / `x team`

Two variants do drop lines without a literal term:

- `Zor<span>bex</span>` (the tag removed)
- `Zor⠀bex` with U+2800 (the gap variant still matches through the removed form)

Both still hold the term once the markup or invisible character is taken out, so this is the intended behaviour.

## Q5: tests in PowerShell and spot mutations

Each mutant fails at least its own targeted test, and most also fail a fuzz test:

- `R1_pct_inline`: 3 failed.
- `R1_html_inline_fill`: 2 failed.
- `R2_unknown`: 3 failed.
- `R3_strip`: 3 failed.
- `R3_gap`: 2 failed.
- `R4_quoted`: 3 failed.

The round 4 survivors are now killed:

- `F4_weak_empty`, `F4_segment_weak`, `F6_quotes`, `F6_dashes` and `F8_sep_term`: 1 failed each.
- `F2_cut_empty_only` and `F2_cut_space_only`: 2 failed each.

The three survivors are listed under accepted residual risk.

## Q6: engine rule 1 and line endings

- Grep for naruto, hunter, hxh, genre, anime, media, chakra and universe comparisons: the only hit is VU:746, an error message string. There is no branch.
- vault-universe.ts: CRLF=767, LF=767, bare LF=0. vault-universe.test.ts: CRLF=1043, LF=1043, bare LF=0. These match the builder's counts.

## Checks (PowerShell, from apps/web)

| Check | Result | Output |
|---|---|---|
| `npx vitest run src/lib/import/vault-universe.test.ts` | pass | `Test Files  1 passed (1)`, `Tests  103 passed (103)`, exit 0 |
| `npm run typecheck` | pass | `> web@0.1.0 typecheck` / `> tsc --noEmit`, no errors, exit 0 |
| Scratch copy, unmutated, with all probes | pass | `Test Files  3 passed (3)`, `Tests  105 passed (105)` |

## Failed or skipped

- No git diff (git is forbidden).
- The importer was not run (forbidden).
- In my first copy attempt, PowerShell 5.1 read the files as ANSI and mangled the non-ASCII text. I redid the copies as UTF-8 before taking any results.
- Seven `R3-in-*` lines in `results-r5.txt` say LEAK. This is a probe artefact: the needle `line` also matches the surviving `Kept line.`, and in each case the output is only `Kept line.`.

## Questions for the owner

None. Under the final-round rule, the residual items above are accepted. They need no further rounds.
