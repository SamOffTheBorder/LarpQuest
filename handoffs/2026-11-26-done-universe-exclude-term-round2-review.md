# Review: universe importer `--exclude-term`, round 2

Reviewer: Claude Opus subagent. Author: Claude Sonnet. Date: 2026-11-26.
Brief: `handoffs/2026-11-26-reviewer-universe-exclude-term-round2.md`. Done note: `handoffs/2026-11-26-done-universe-exclude-term-fixes.md`.

## Verdict

**REQUEST CHANGES.** Every probe from my round 1 table is fixed. Fuzzing found no output with a term on a line. Front matter, normalisation, the exact flag and the dry run all meet the brief. Several new fix-now leaks remain, though:

- setext and thematic-break handling;
- a heading line that contains a comment opener;
- table rows without a leading pipe;
- a term split across blockquote lines;
- inline markup splits.

Two more issues are fix-now:

- a zero-width-only term passes the parser and wipes every note;
- the final `.trim()` can change the first kept line.

## Checks (PowerShell, from `apps/web`)

| Check | Result |
|---|---|
| `npx vitest run src/lib/import/vault-universe.test.ts` | First run: exit 1, see the note below. Re-run: 1 file, **68 passed**, exit 0. |
| `npx vitest run src/lib/import` | First run: 1 failed, 23 passed files (308 tests ran). Re-run: **24 files, 376 passed**, exit 0. |
| `npm run typecheck` | `tsc --noEmit`, exit 0. |
| Byte counts | All three files are CRLF with 0 bare LF, matching the done note (table below). |

Byte counts:

| File | Bytes | CR | LF | Bare LF |
|---|---|---|---|---|
| `vault-universe.ts` | 31167 | 634 | 634 | 0 |
| `run-universe-from-vault.ts` | 2952 | 52 | 52 | 0 |
| `vault-universe.test.ts` | 36953 | 637 | 637 | 0 |

**Note on the first failure.** The first run failed with RolldownError "Unterminated regular expression" at `apps/web/scripts/import-reference-images.mjs:325`. That regex holds literal U+2028/U+2029 characters, and `vault-universe.ts:18` imports the script.

- The script's mtime (00:48:23) fell inside my run, so another process edited it concurrently. The file is outside this review.
- The re-run at 00:48:33 passed, and the mtime has not changed since.
- I report this as a transient failure caused by an out-of-scope edit. Whoever owns that script should confirm that its U+2028/U+2029 regex is intended. A literal line separator in a regex literal is fragile.

## Probe table

The probe lives at `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r2probe\filter2.probe.test.ts`. It ran with its own config, `...\r2probe\probe.config.mjs`, and imported the module by absolute path; 12 of 12 probe tests passed.

- Raw results: `...\r2probe\results.txt`.
- Dry-run fixtures: `...\r2probe\dry\run-*`.
- The round 1 probe is at `...\scratchpad\exterm\filter.probe.test.ts`.

Nothing was ever written under `apps/web`, so nothing needed moving. All fixtures use invented names: Zorbex, Brindle Court, Tanner, Open Door.

Terms are "Zorbex" or "Brindle Court" unless stated. "Leak" means term or section text survives.

### Round 1 baseline

| # | Shape | Round 2 |
|---|---|---|
| Q1a | Curly and straight apostrophes, possessives | Fixed |
| Q1b | NBSP, double space, line break, tab, U+202F between words | Fixed |
| Q1c | `[[Brindle-Court]]`, `Brindle_Court`, `Brindle%20Court`, `Zorbex_Order`, `#heading\|alias` | Fixed |
| Q1d | Plurals | Survive, by decision |
| Q1e | NFD, soft hyphen, `**Brin**dle` | Fixed |
| Q1f | Normal "Open Door" against "the open door" and "open-door"; "Open doors" | Dropped / dropped / kept, by decision. Exact drops neither of the first two. |
| Q2a | `#` inside a fence within a section | Fixed |
| Q2b | False H1 inside a fence | Fixed |
| Q2c | Fence split by a blank line | Fixed |
| Q2d | Setext `===` / `---` heading after a blank line | Fixed |
| Q2e | Heading-level nesting | Fixed |
| Q2f | Table with a matching header | Whole table dropped, by decision |
| Q2g | Pipe-less table (`a \| b` rows) | Whole table dropped. Over-drop of the non-matching rows, a note only. |
| Q2h | Paragraph that runs into a list or table | Fixed |
| Q2i | Lazy continuation, including nested | Fixed |
| Q2j | List item plus an indented paragraph | Fixed |
| Q2k | Quote, lazy quote, callout | Fixed |
| FM1-FM4 | Front matter shapes, including unclosed | Fixed. Flags false, false, false for unclosed. |
| FM5-FM8 | Controls | OK |
| CM1 | Multi-paragraph `%%` comment | Fixed |

### New shapes, round 2

| # | Shape | Result |
|---|---|---|
| S1 | `- - -` thematic break, then `Zorbex Hall` / `---`, then body after a blank | **Leak**. The body after the blank survives. |
| S2 | Same with `* * *` | **Leak** |
| S4, S5, S20 | Matching paragraph that runs into a list | Term dropped, small over-drop |
| S6-S8, S10, S19 | Setext after a blank line, after ATX, or under a two-line paragraph | OK |
| S9 | `===` against `---` levels | OK. H1 and H2 nest correctly. |
| S11 | `\| --- \|` table delimiter | OK. Not read as setext. |
| S12 | `---` thematic break after a blank line | OK. Not read as a heading. |
| S13 | Inside a dropped section: blank, `---`, `---` | **Leak**. Read as an H2 whose text is `---`, which ends the section, so the rest of the section survives. |
| S14 | Inside a dropped section: `> quote`, then `---` | **Leak**. False heading ends the section. |
| S15 | Inside a dropped section: `    indented code`, then `---` | **Leak** |
| S16 | Inside a dropped section: `> quote`, then `===` | **Leak** |
| F1, F2 | Backtick info string, as in an inline ```` ```x``` ```` at line start | Opens a false fence. F2 drops the whole note. Over-drop. |
| F7 | `## Zorbex %%` on the heading line | **Leak**. The heading is swallowed into an opaque block; its section body survives. |
| F8 | One odd `%%` in prose | Drops the following paragraphs. Over-drop. |
| F10 | `## Zorbex <!-- gm` on the heading line | **Leak**, same as F7 |
| T1 | Matching table header, then a row with no leading pipe (`c \| d`) | **Leak**. That row and later rows are kept. |
| T3 | `> The Brindle` / `> Court meets.` | **Leak**. The term is split across blockquote lines. |
| T5a | `Brindle&nbsp;Court` | **Leak** |
| T5b | `Brindle\_Court` | **Leak** |
| T5c | `` `Brindle` Court `` | **Leak** |
| T5d | `[[Brindle]] Court` | **Leak** |
| T5e | `<b>Brindle</b> Court` | **Leak** |
| T6 | `Zor<U+FEFF>bex` | **Leak**, low severity |
| T7 | U+2011 or an en dash between words | Not matched. Owner decision. |
| T8 | Normal term `Brindle-Court` against text `Brindle Court` | Not matched. Asymmetric with Q1c. |
| T9 | Term `İzmir Gate` against `izmir gate` | Not matched. Edge case. |
| T10 | `BrindleCourt` | Not matched, by design |
| Z1 | Term of three U+200B characters | **Accepted by the parser.** The prep'd pattern is empty and matches everything: `{"text":"","dropped":2}`. |
| Z2 | Term `a<SHY>b<SHY>` | Accepted with a prep'd length of 2. Harmless but inconsistent. |
| FZ | Fuzz: 6000 random notes, 12000 filter runs | 0 outputs with a term on a line. 3 outputs are not a line subsequence, all from `.trim()`; see finding 7. |

## Answers

**Q1, round 1 probes.** All fixed (table above). Q1d and Q1f are by decision; Q2g is an over-drop note.

**Q2, setext headings.** The rule is "underline accepted only when the previous unit is not text". It works after a blank line, after ATX and for multi-line paragraphs (S6-S10, S19), and `===` and `---` nest correctly. It still leaks in two directions.

1. *Too strict:* `LIST_ITEM` (`vault-universe.ts:235`) matches `- - -` and `* * *`. A thematic break therefore counts as a text unit, and the matching setext heading after it is refused (S1, S2).
2. *Too loose:* the underline check at :283-292 has no context check, so the `---` / `===` line becomes a heading in three shapes:
   - after a lone `---` (S13);
   - after a blockquote line (S14, S16);
   - after an indented code line (S15).

   CommonMark allows none of these: a setext underline cannot follow a quote, indented code or a lazy line, and a `---` line by itself is a thematic break. Each one ends a dropped section early, so the rest of the section leaks.

   `| --- |` and a `---` rule after a blank line behave correctly (S11, S12).

Rule to adopt:

- Treat `- - -`, `* * *`, `***`, `___` and `---` alone as thematic breaks, never list items or paragraph text.
- Accept an underline only after a paragraph run of plain lines. "Plain" means not a quote, not 4+ space indented code, not a list item, not a table row, not a thematic break, and not a lazy continuation of one of these. This includes a run directly after another text line, which CommonMark allows.

**Q3, front matter.** Correct:

- public text always gets `false`;
- private text gets `true` only with its own closed front matter;
- unclosed front matter uses body rules (FM1-FM4);
- grouping by top-level key works;
- block scalars, flow and block lists, a blank line inside a scalar, the `...` closer, CRLF and an emptied block (removed) all behave correctly.

Minor (Q3h): a column-0 YAML comment line also takes the following `  - a` line with it. Not rendered, so a note only.

**Q4, normalisation and separators.** Correct:

- NFKC;
- the soft hyphen, U+200B-D and U+2060 strip;
- the apostrophe map;
- whitespace joins: NBSP, tab, double space, line break, U+202F;
- the `[*~=]` copy;
- `_` and `%20` as separators, and `-` for normal terms only.

Gaps:

- U+FEFF is not stripped (T6, `:195`).
- Inline markup between words defeats the match (T5). The `[*~=]` copy covers emphasis only, not `[[ ]]`, backticks, backslash escapes, HTML tags or `&nbsp;`.
- A normal term written with `-` does not match the text with a space (T8, `termWords` :196 splits on whitespace only).

**Q5, `--exclude-term-exact`.** Correct:

- case-sensitive;
- `-` is not a separator;
- NBSP and line joins and wide forms match;
- repeatable;
- the parser errors name the flag for a missing value, `ab` and `   zq   `.

Dedupe works: `["  Brindle Court  ","Brindle Court","brindle court"]` gives two exact terms, and normal `Zorbex`/`ZORBEX` gives one. A term in both lists keeps the normal one with one note line.

The dry run (E2):

- prints no note text and no dropped lines (sentinel strings absent);
- shows `Tanner (exact): 1` and the "Notes that lost" counts.

Nits:

- With exact `Zorbex` + `ZORBEX` against normal `Zorbex`, the overlap count is 2. The note line says "2 term(s)" for one normal term.
- `--exclude-term-exact --dry-run` reports a length error rather than a missing value. Slightly misleading.

The usage line (`run-universe-from-vault.ts:3-4`), the semantics comment (:6-8) and the pass-through (:21) are correct.

**Q6, performance.** The term patterns do not backtrack badly. All runs used several multi-word terms:

| Input | Time |
|---|---|
| One 50,000-character line: prose, `_`/`%20`/space/mixed separator runs, emphasis noise, exact terms | 0-1 ms each |
| 5,000 short lines: prose, a match at the end, list items, headings, lazy lines, a table, a setext scan, 5,000 front matter keys | 1-4 ms each |

One quadratic case is outside the term patterns: `TABLE_DELIMITER` (:237) on a long run of spaces in the line after a matching table header row.

| Spaces | Leading position | Trailing position |
|---|---|---|
| 20k | 179 ms | 140 ms |
| 50k | 904 ms | 857 ms |

Low severity.

**Q7, tests.** The subset test (`vault-universe.test.ts:592-615`) is a whole-line in-order subsequence check, but it filters blank output lines first. It would not catch finding 7, because the scan fixtures have no indented first line.

Weak tests:

- `:503-509` asserts only "no Zorbex" and "not equal to one specific string". Any over-drop passes.
- `:528`: `not.toMatch(/Zorbex/)` would also have passed on round 1 code.
- `:458-468` covers setext only after a blank line or heading, so S1/S2/S13-S16 are untested.
- No test exercises a matching heading line that contains `<!--` or `%%`, or a table row without a leading pipe.

The `tags:` change is as expected under finding 7. I found no other weakened assertion beyond fixture rewording. The old-name grep in the test file returned 0.

**Q8.** See Checks.

**Split and GM handling.** The secret split, GM front matter and `gm-private` still run before the filter. The "never resurrects" test and my probes show no private text reaching the public canon. Rule 1 holds: there are no genre or universe names in the code.

## Findings (ranked)

1. **fix-now: false setext headings end a dropped section early.** In `vault-universe.ts:283-292`, the underline is accepted with no context check after:
   - a lone `---`;
   - a `>` line;
   - a 4-space indented line.

   S13-S16 leak the section tail. Apply the Q2 rule.
2. **fix-now: thematic breaks are parsed as list items.** `LIST_ITEM` at `:235` matches `- - -` and `* * *`. The following matching setext heading is refused, so its section body leaks (S1, S2). Test for a thematic break before testing for a list item.
3. **fix-now: a heading line holding `<!--` or `%%` is swallowed as opaque.** `opaqueEnd` runs before the ATX check (`:276-278`), so `## Zorbex <!-- note` is not a heading and its body leaks (F7, F10). Check ATX first, and treat a comment that opens on a heading line as part of that heading.
4. **fix-now: table rows with no leading pipe survive a matching header.** `TABLE_ROW` at `:236`, used at `:389-394`, requires `^\s*\|`. GFM rows need no leading pipe (T1). Once a header and delimiter are seen, continue the table to the next blank line or non-table block.
5. **fix-now: a term split across blockquote lines.** `> The Brindle` / `> Court meets.` survives (T3). Match quote and callout paragraphs on the text with `>` markers stripped and the lines joined. The same applies to list item lazy lines.
6. **fix-now: inline markup splits that render as the term** (T5): `&nbsp;`/`&#160;`, `\_`, inline code, `[[Brindle]] Court`, `<b>…</b>`. Add a third matching copy (next to the `[*~=]` copy at `:333`) that strips:
   - `[[`, `]]` and the `|alias` target;
   - backticks;
   - backslash escapes;
   - HTML tags;
   - the NBSP entities.
7. **fix-now: the final `.trim()` breaks subtractivity.** At `:451`, `.trim()` turns a kept first line `    indented code` into `indented code`. That changes indented code into a paragraph and outputs a line that was never in the input (3 of 12,000 fuzz outputs). Trim blank lines only, for example with `/^\n+|\n+$/g`.
8. **fix-now: a zero-width-only term wipes every note.** The parser checks `value.trim().length` before prep (`:593-596`). Three U+200B pass and yield an empty pattern that matches every block (Z1). Validate the length after `prep`/`termWords`, and reject a term with no letter or digit.
9. **fix-now (low): U+FEFF inside a word.** Add U+FEFF to the strip set in `prep` (`:195`) (T6).
10. **owner-decision: a false fence from a backtick info string.** At `:238`/`:250`, ```` ```x``` ```` at a line start opens a fence (F1, F2). This over-drops a whole note, and contrived shapes could misplace a real fence boundary. CommonMark forbids a backtick in a backtick fence's info string. Also limit the fence indent to 0-3 spaces.
11. **owner-decision: an odd `%%` in prose drops the following paragraphs** (F8). Over-drop. This is acceptable if private-comment safety comes first.
12. **owner-decision: separator asymmetry.** A normal term with `-` does not match the spaced text (T8, `:196`). U+2011 and the en dash are not separators (T7). Turkish dotted İ does not case-fold (T9).
13. **low: `TABLE_DELIMITER` is quadratic** on long space runs (`:237`): 50k spaces take about 0.9 s. Trim the line first, or drop the ambiguous `[ \t]*\|?[ \t]*` section.
14. **low: dry-run overlap counts exact variants** (E1: "2 term(s)" for one normal term). The `--exclude-term-exact --dry-run` error text is misleading.
15. **tests:** add failing-first tests for findings 1-9. Tighten `:503-509` and `:528` to exact expected output. The subset test should also compare blank-stripped lines without trimming, so finding 7 is caught.

## Open questions for the owner

- Findings 10-12: accept the over-drops and the separator asymmetry, or fix them now?
