# Review: universe importer `--exclude-term` (2026-11-25)

Reviewer: Claude Opus subagent. The builder was a Claude Sonnet subagent; I wrote none of this code.

Reviewed:
- `apps/web/src/lib/import/vault-universe.ts`: `filterExcludedTerms` (lines 178-291), `scanVault` (308-334), `formatVaultDryRun` (337-353) and the `--exclude-term` parser (405-411).
- `apps/web/scripts/run-universe-from-vault.ts`.
- `apps/web/src/lib/import/vault-universe.test.ts`, the `--exclude-term filtering` block (359-454).

Judged against `handoffs/2026-11-25-reviewer-universe-exclude-term.md`.

**Verdict: REQUEST CHANGES.**

What is right:
- The order is right: the split runs first, and the filter runs on public and private text separately.
- The filter is subtractive.
- The dry run never prints note text.

What is wrong:
- Several common note shapes let text from a block that names a term survive in canon (findings 1-7). The worst one leaks a whole heading section into public canon.
- The tests use the owner's real campaign names (finding 8).

## Checks run

From `apps/web` in PowerShell, re-run at the end of the review:

| Check | Output | Exit code |
|---|---|---|
| `npx vitest run src/lib/import/vault-universe.test.ts` | `Test Files  1 passed (1)`, `Tests  42 passed (42)` | 0 |
| `npm run typecheck` (`tsc --noEmit`) | no errors | 0 |

Byte counts after the change: all three files are still CRLF.

| File | Bytes | LF | CRLF | Bare LF |
|---|---|---|---|---|
| `vault-universe.ts` | 21790 | 446 | 446 | 0 |
| `run-universe-from-vault.ts` | 2741 | 50 | 50 | 0 |
| `vault-universe.test.ts` | 24722 | 454 | 454 | 0 |

Probes:
- Synthetic fixtures with invented names only (Zorbex, Brindle Court, Brindle Warden, Mother Quill).
- They live in the scratchpad (`...\scratchpad\exterm\filter.probe.test.ts`, with a scratch `probe.config.mjs`), and I ran them with vitest from `apps/web`: 7 passed, exit 0.
- `tsx` is not installed, so vitest ran them instead.
- Nothing was written into the repo.

Not run: build, database, git, network, model or agy calls. I opened no vault and no campaign folder.

## Probe results

| Case | Result |
|---|---|
| Public text that starts with a `---` rule after real front matter, then a `## Zorbex` section | **Leak.** Output `"---\nThe lair lies under the old mill.\n\n## Market\nFish stalls."`: the section body stays in public canon (finding 1) |
| The same, with a later `---` closing the false front matter | **Leak** (finding 1) |
| A leading `[!gm]` callout moved to private, leaving `---` at the top of public text | **Leak:** the second line of a two-line paragraph that names Zorbex stays public (finding 1) |
| Private text where the cut walk-back pulls up a `---` | **Leak:** `"---\nThe secret is kept here.\nThe lair lies under the old mill."` (finding 1) |
| A note made wholly private by unclosed front matter (reason `unclosed-front-matter`) | **Leak:** the section body survives in private canon (finding 1) |
| Controls: real closed front matter (reason `secret-line`), and a `---` mid-body | Dropped correctly |
| `# shell comment` inside a fence in a `## Zorbex` section | **Leak:** `"# shell comment\n```\nThe lair lies under the old mill.\n\n## Market..."` (finding 2) |
| `# Zorbex note` inside a fence in `## Market` | **Over-drop:** everything to the end of the note goes, including the unrelated `## Docks`, and a stray "```sh" is left behind (finding 2) |
| A fence split by a blank line, with the term in the first half | **Leak:** the second half and the closing fence survive (finding 2) |
| A multi-paragraph `%%` comment in private text, with the term in the first paragraph | The second paragraph and the closing `%%` survive (finding 2, low) |
| Curly apostrophe in the note with a straight one in the term, and the reverse | **Leak** both ways (finding 3) |
| Two-word term with NBSP, U+202F, a double space, a tab or a line break between the words | **Leak** in every case (finding 3) |
| NFD accent, soft hyphen inside the name, `Brindle **Court**` | **Leak** (finding 3, low) |
| Possessives `Zorbex's` and `Zorbex’s` | Dropped (the builder's claim holds) |
| Setext `Zorbex` / `======` (or `------`), then a blank, then the body | **Leak:** the body after the blank survives (finding 4) |
| ATX `## Zorbex` section followed by a setext `Market` / `======` | **Over-drop:** the Market section is dropped (finding 4) |
| `- Zorbex members meet at` / `the old mill every night.` (lazy line, top level and nested) | **Leak:** `the old mill every night.` survives (finding 5) |
| `The Zorbex keep these things:` followed directly by a list, or by a table | **Leak:** the list or table survives (finding 6) |
| Front matter: block scalar `summary: |` with the term on its second indented line | **Leak:** `summary: |` and the first scalar line survive (finding 7) |
| Front matter: a matching `  - zorbex` tag, and a nested `name: Zorbex Keep` | **Over-drop:** the sibling `  - history` and `region: North` go too (finding 7) |
| Front matter: next top-level key, closing `---` or `...`, front matter emptied by drops | Correct: these are never eaten, and emptied front matter is removed |
| `[[Brindle_Court]]`, `[[Brindle-Court]]`, `(Brindle%20Court.md)` for the term `Brindle Court`, and `Zorbex_Order` for `Zorbex` | **Leak** (findings 9 and 11) |
| `Zorbex-Order`, `[[Brindle Court#History\|history]]` | Dropped |
| `Brindle Wardens` for `Brindle Warden`; `Zorbexes` for `Zorbex` | Survive (finding 12) |
| Header row of a table matches | Only the header goes. The delimiter and data rows stay as a headless table (finding 13) |
| Pipe-less table with the term in one row | The whole table is dropped as one paragraph (over-drop, in the safe direction; no action) |
| The planned common-phrase term in ordinary lower-case prose | The paragraph is dropped (finding 14). The hyphenated and plural forms are not |
| List item with an indented paragraph after a blank; blockquote or callout run | Correct |
| Fuzz: 6000 random texts, LF and CRLF | 0 outputs that are not a line-subsequence of the input; 0 outputs with a term on one line; 0 public lines that were not in the public input |
| Dry run with sentinel text in both kept and dropped blocks | No sentinel printed. With no terms, nothing is added, and `undefined` and `[]` print the same |
| Duplicate terms `Zorbex`, `Zorbex` | perTerm `Zorbex: 8` against 2 real drops (finding 10). The per-note counts are correct |
| Parser errors for an empty, short, missing or `--`-prefixed value | The message never echoes the value |

## Findings (ranked)

1. **Fix-now (high). The filter re-detects front matter in split output, then filters line by line.**
   - Where: `vault-universe.ts:216` (`frontMatterInfo(lines)` runs on whatever text it is given) and `:224-233`, where each line is tested alone at `:226`.
   - What happens: public text never holds real front matter, because `splitCleanNote` starts after `fm.end`. Even so, any text whose first line is `---` is treated as front matter, up to the next `---` or `...`, or to the end of the text if there is none. Inside that span only the lines that name the term are removed; the rest of the heading section or paragraph stays.
   - Four ways to reach it, all probed:
     - a `---` rule straight after the front matter (public);
     - a leading GM callout moved to private, leaving a divider on top (public);
     - the cut walk-back pulling a divider to the top of private text;
     - a note made wholly private by unclosed front matter, where the whole body is then filtered line by line.
   - Fix: stop the filter guessing. Add a parameter (for example `{ frontMatter: boolean }`).
     - `scanVault` passes `false` for `publicText` every time.
     - For `privateText` it passes `true` only when the private text begins with the note's own closed front matter.
     - Unclosed front matter is always filtered with the body rules.
   - Add a test for each of the four shapes.

2. **Fix-now (high). Fenced code blocks are not respected, so drops go wrong in both directions.**
   - Where: `:248-252`, where the section walk tests `HEADING` on every line, including lines inside a fence; and `:283-286`, the paragraph run.
   - Under-drop: a `#` comment inside a fence ends the dropped section early.
   - Under-drop: a fence that holds a blank line is split into two "paragraphs". The second half and the closing fence survive, and the stray closing fence then opens a code block that runs to the end of the note.
   - Over-drop: a `# ...` line inside a fence that names the term starts a false H1 section that drops the rest of the note, and leaves an unclosed fence opener behind.
   - A multi-paragraph `%%` comment has the same shape. It is low on its own, since the surviving paragraph does not name the term.
   - Fix: treat a fence as one opaque block: ``` or `~~~`, up to three spaces of indent, closed by the same character at the same length or longer.
     - Skip heading detection inside a fence.
     - Drop a top-level fence whole if any line in it matches.
     - Treat a multi-line `%%` comment the same way.
   - Worth considering instead: take block boundaries from the `marked` Lexer that `stripPrivateSections` already uses. The `raw` text of its top-level tokens reassembles the source, and it already handles fences, setext headings, lazy continuation and lists interrupting paragraphs, so it would cover findings 2 and 4-6 in one change.

3. **Fix-now (high). Apostrophe and whitespace variants are not matched.**
   - Where: `:182-184` (`termPattern` uses the term's literal characters) and `:204-207` (`hits` joins lines with `\n`, so a name wrapped across two lines never matches).
   - What leaks:
     - A curly apostrophe against a straight one, in either direction.
     - A multi-word term with NBSP, U+202F, a double space, a tab or a line break between the words. Phones and Obsidian insert curly apostrophes and NBSP routinely, and wrapped prose splits two-word names often.
     - Lower priority: NFD accents and a soft hyphen inside a name.
   - Fix:
     - Normalise both the term and the joined block before testing: NFKC; strip U+00AD and the zero-width characters U+200B-U+200D and U+2060; map `’ ‘ ʼ ′` to `'`.
     - Build the pattern from the term's words joined with `\s+`.
     - Only the yes/no test changes. Output still copies the original lines, so the filter stays subtractive.
   - Optional: emphasis splitting a name (`Brindle **Court**`) could be handled by also testing a copy with `*`, `~` and `=` removed.

4. **Fix-now (medium). Setext headings are not headings.**
   - Where: `:186`, where `HEADING` is ATX only, and the section walk at `:242-255`.
   - Under-drop: in `Zorbex` / `======` (or `------`), the underlined text drops as a paragraph, but the section body after the first blank line survives.
   - Over-drop: an ATX section runs through a following setext heading and drops it.
   - Fix: treat a text line followed by `^ {0,3}=+[ \t]*$` as level 1, or by `^ {0,3}-+[ \t]*$` as level 2, both when starting a section and when ending one. A `---` directly under a text line is a setext H2 in CommonMark, not a rule.

5. **Fix-now (medium). Lazy list continuation lines survive.**
   - Where: `:266`. The head continuation requires `indentOf > base`, so a following line with no indent is not part of the item (`:276` has the same limit).
   - Probe: `- Zorbex members meet at` / `the old mill every night.` keeps the second line. The nested form leaks the same way.
   - Fix: at `:266`, accept any following non-blank, non-structural line, whatever its indent (CommonMark lazy continuation). Keep the indent rule for lines that come after a blank.

6. **Fix-now (medium). A matching paragraph that runs straight into a list or a table leaves the list or table.**
   - Where: `:285`, where the run stops at the first `isStructural` line.
   - Probe: `The Zorbex keep these things:` followed directly by a list keeps the list. The same happens with a table under `The Zorbex roster:`.
   - The builder's own test name at `vault-universe.test.ts:379` describes a paragraph as a "run of non-blank lines". The code is narrower than that.
   - Fix: when a paragraph matches, extend the drop through the list items or table rows attached to it, up to the next blank line or heading. When the paragraph does not match, keep judging those items one by one, as now.

7. **Fix-now (medium). The front matter continuation groups wrongly in both directions.**
   - Where: `:226-229`.
   - What is fine: it cannot eat the next top-level key or the closing fence. It is bounded by `fmEnd` at `:221`, and `---` does not match `-[ \t]`.
   - Under-drop: in a block scalar (`summary: |` followed by indented lines), a match on a later line leaves `summary: |` and the earlier scalar lines.
   - Over-drop: a matching `  - zorbex` takes its sibling `  - history`, and a nested `name: Zorbex Keep` takes its sibling `region: North`.
   - Scope: only private canon of wholly private notes, since public text never holds front matter, plus finding 1's misdetection, which finding 1's fix removes.
   - Fix: group by top-level key. A group is a column-0 line that does not start with `- `, plus every following indented or `- ` line up to the next such line. Drop the whole group when any line in it matches. It can over-drop sibling tags, which costs little in private-only front matter, and it never under-drops.
   - Add the block-scalar case to the test at `vault-universe.test.ts:399-404`.

8. **Fix-now. Real campaign names in the test fixtures.** This comes from the Manager's brief, not from the builder.
   - Where: `vault-universe.test.ts:384-385`, `:389-390` and `:448`. These use the two campaign names the Manager's brief suggested.
   - Line 389 also embeds a vault-style folder path that carries one of those names.
   - Replace them with invented names, for example `Zorbex` against `Zorbexen` for the near-miss test, and `Tanners' Guild` for the apostrophe case.
   - The reviewer handoff and the builder's done note in `handoffs/` contain the same names. That is the Manager's call.

9. **Fix-now (low to medium). `_` and `%20` hide names in links.**
   - Where: `:183`. The boundary class counts `_` as a word character, and the spaces in a term are literal.
   - What leaks: `[[Brindle_Court]]` and `(Brindle%20Court.md)` for the term `Brindle Court`, and `Zorbex_Order` for `Zorbex`.
   - Fix: drop `_` from the boundary class, and accept `_` and `%20` as separators between a term's words. Neither turns up in ordinary prose, so there is little over-drop risk.

10. **Fix-now (low). Duplicate terms inflate the counts.**
    - Where: the parser at `:409` (no dedupe), the per-term loop at `:326`, and `drop` at `:211`.
    - `Zorbex` given twice reports 8 for 2 real drops, and the dry run prints the term twice (`:348`). Case variants count separately.
    - These are counts only, with no leak, but they mislead the owner reading the dry run.
    - Fix: dedupe case-insensitively at `:409`, after the normalisation from finding 3.

11. **Owner-decision. A hyphen between the words of a multi-word term.**
    - `[[Brindle-Court]]` survives for `Brindle Court`. Treating `-` as a separator would catch it, but it would also catch hyphenated forms of the planned common-phrase term in ordinary prose.
    - Recommend: accept `-` for proper-name terms only if finding 14 adds an exact mode for the common phrase.

12. **Owner-decision. Plurals.**
    - `Brindle Wardens` survives for `Brindle Warden`, as the word-boundary rule intends. For dropping invented groups this is a real gap, because group names are often used in the plural.
    - Recommend: for now the owner passes plural forms as extra terms. That needs no code change, and the per-term counts confirm them.
    - Alternative: an optional `(?:s|es)` suffix. It would also widen the common phrase.

13. **Owner-decision. A matching table header leaves a headless table.**
    - Where: `:256-260`. This follows the brief ("one table row"), but the rows under a header that names the term are about that term.
    - Recommend: when the row directly above a `| --- |` delimiter matches, drop the whole table, mirroring the heading-section rule.

14. **Owner-decision. Case-insensitive matching over-drops the planned common-phrase term.**
    - Any paragraph that uses the phrase in ordinary lower-case prose is dropped whole.
    - Recommend: an opt-in exact, case-sensitive flag for that term (for example `--exclude-term-exact`), or accept the over-drop and check the per-note counts in the dry run before importing.

15. **Fix-now (low). The subset test is weaker than it reads.**
    - Where: `vault-universe.test.ts:424-430`. It checks `toContain(line)` against the whole pre-filter canon string, which is substring containment. A short surviving line could match inside a longer one.
    - The property itself holds by construction, and my fuzz confirmed it.
    - Fix: check line membership (`without.canonBible[path].split('\n')` contains `line`) or a line subsequence.

## Answers to the handoff questions

- **Q1, matching:**
  - Curly against straight apostrophe: no match either way. Should match; finding 3.
  - NBSP, double space, line break: no match. Should match; finding 3.
  - `_` and `%20`: no match. Should match; finding 9.
  - `-` in a multi-word term: no match. Owner-decision; finding 11.
  - Possessives (straight and curly): match, as the builder said.
  - Plurals: no match. A real gap for invented group names; owner-decision, finding 12.
- **Q2, blocks:**
  - A `#` inside a fence ends a section early (under-drop) and can start a false section (over-drop); finding 2.
  - Setext headings: finding 4.
  - Headless table: owner-decision, finding 13.
  - Paragraph into a list: under-drop, finding 6.
  - Lazy continuation: under-drop, finding 5.
- **Q3, front matter continuation:** it never eats the next top-level key or the closing `---`/`...`. It is not correct, though: it under-drops block scalars and over-drops siblings (finding 7).
- **Q4, order and isolation:**
  - Confirmed: `scanVault:318` splits first, and `:320-321` filter public and private text separately with no shared state other than counts.
  - The filter only copies input lines; with no drops it returns the input untouched (`:289`); `:290` only trims and collapses blank lines.
  - Fuzz over 6000 texts found 0 violations.
  - The subset test proves the property only loosely (finding 15).
- **Q5, dry run:**
  - Confirmed: only counts and paths are printed (`:346-351`).
  - Nothing is added without terms.
  - Parser errors do not echo the value.
  - The runner's catch (`run-universe-from-vault.ts:44-50`) prints only for the arguments or locality phase, or a safe error type.
  - The only defect is count inflation (finding 10).
- **Q6, fixtures:** yes; finding 8.
- **Q7, checks:** vitest 42 of 42, exit 0; typecheck exit 0; all three files CRLF with 0 bare LF.

## Not flagging

- No genre or universe names were added to engine code. The "NarutoLarp schema" error text at `vault-universe.ts:426` predates this change.
- Older tests at `vault-universe.test.ts:64-98` and `:292-328` use a vault-style folder prefix. This predates the change; renaming it at the same time as finding 8 is optional.
- Pre-existing: the `cutLine` walk-back can reach the closing front matter fence and make the whole note private. This fails closed.
- A pipe-less table that names a term is dropped whole. That is an over-drop in the safe direction.
