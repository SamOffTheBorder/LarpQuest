# Review note: campaign import audience split and configured entity parser (privacy review, part 1 of 2)

**By:** Reviewer (Claude Opus subagent; not the author, Codex Terra)  **Date:** 2026-11-23
**Handoff:** handoffs/2026-11-23-reviewer-campaign-import-config-audience.md
**Reviewed:** `apps/web/src/lib/import/campaign-audience.ts` (128 lines), `extractConfiguredEntityBlocks` in `apps/web/src/lib/import/entity-block-parser.ts` (lines 319-386), their tests.
**Judged against:** spec `openspec/changes/campaign-import-config/specs/campaign-import/spec.md` lines 93-171, design decisions 3 and 5, Manager round-2 decisions 1-8, done notes 2a (both rounds) and 3a.

## Summary
On the real campaign folder with the real settings file the splitter is correct: every private-by-marker item I found by reading the sources myself is absent from the public side, public plus private is exactly each input, line for line and in order, and the entity counts match the builder's claims. No private text reaches an entity on the real data.

The grammar is narrower than Markdown, though. Ordinary Markdown forms that a GM could plausibly type leave private text on the public side: setext headings, underscore or single-star emphasis around the label, a byte order mark before a private heading, front matter before a banner, lazy blockquote continuation, multi-paragraph footnotes and HTML comments, and a marker in the middle of a heading. None of these occurs in the real folder today (checked, see below). They are latent leaks that the next edit to the campaign could trigger.

**Verdict: REQUEST CHANGES** (latent leaks; no leak on current real data).

## Findings (ranked)

Every input below is synthetic. "canary" stands for the private text. Every leak was reproduced by `evasion.ts` (output pasted below).

| # | Severity | File:line | Smallest input | What happens | Mark |
|---|---|---|---|---|---|
| 1 | leak | campaign-audience.ts:12, 53-74 | `GM-private\n==========\n\ncanary\n` (also `Public\n\nGM-private\n----------\n\ncanary\n`) | Setext headings are not recognised. The label line has no colon, so it counts as a mention and the whole section stays public. Decision 1 makes "the start of a heading" a marker. A setext heading is a heading. | fix-now |
| 2 | leak | campaign-audience.ts:9-11 | `_GM-private:_ canary`, `__GM-private:__ canary`, `*GM-private*: canary`, `## _GM-private_\n\ncanary` | Only `**` bold variants are accepted. The lookbehind `(?<![\p{L}\p{N}_])` at L10 also rejects a leading `_`, so underscore emphasis can never match. Decision 1 says "with or without bold marks". Italic and underscore-bold render the same to a reader and are a natural thing to type. I think decision 1 is unsafe as worded: it should cover any emphasis delimiters (`*`, `_`, `**`, `__`) around the label. | fix-now (and owner/Manager to widen decision 1) |
| 3 | leak | campaign-audience.ts:9 | `**GM-private** : canary`, `GM-private : canary` | Whitespace between the label (or closing `**`) and the colon defeats the marker. | fix-now |
| 4 | leak | campaign-audience.ts:12, 34-35 | `\uFEFF## GM-private\n\ncanary\n` | A BOM before a private heading defeats the heading regex (`^ {0,3}#`), so the section stays public. A BOM before a banner does work, via `trimStart()` at L35. Windows editors add BOMs. | fix-now (strip a leading U+FEFF before classifying, keep it in the output bytes) |
| 5 | leak | campaign-audience.ts:34-35 | `---\ntitle: x\n---\nGM-private: whole file\n\ncanary\n` | With front matter the banner is no longer the "first non-empty line". Only the banner paragraph goes private and the rest of the "whole-file private" document is public. Obsidian notes commonly start with front matter. | owner-decision (recommend: skip a leading YAML front-matter block when looking for the banner) |
| 6 | leak | campaign-audience.ts:87-99 (depth test at L93) | `> GM-private: x\ncanary lazy\n` | In CommonMark the line is a lazy continuation of the quote paragraph, so it is inside the quote. The splitter sees depth 0 and leaves it public. This departs from decision 4 ("to the end of that quote level"). | fix-now |
| 7 | leak | campaign-audience.ts:53-74 (L70-71) | `## Topic GM-private: x\n\ncanary body\n` | A marker in the middle of a heading splits only the heading line. The section body under it stays public. Decisions 1 and 2 do not cover this case. Failing closed means taking the whole section. | owner-decision (recommend fail closed: the section is private) |
| 8 | leak | campaign-audience.ts:118-123 | `Text[^1].\n\n[^1]: GM-private: x\n\n    canary\n` | A footnote's indented continuation paragraph after a blank line stays public. Lists handle this case (L100-117); footnote definitions do not. | fix-now (or owner accepts: footnotes unused in campaign) |
| 9 | leak | campaign-audience.ts:118-123 | `<!-- GM-private: x\n\ncanary\n-->\n` | The marker paragraph goes private, but later paragraphs in the same HTML comment or HTML block stay in the public raw text. Comments do not render, but the raw source text reaches public sinks. | owner-decision (low; HTML unused in campaign) |
| 10 | leak | campaign-audience.ts:8-10 | `Next,\u00a0if nobody interferes: canary`, `GM\u2011private: canary`, `GM private: canary`, `GM-private\uff1a canary`, `GM-\nprivate: canary` | NBSP inside a label, a non-breaking hyphen, a space instead of the hyphen, a fullwidth colon, or a line break inside the label each defeat the match. | owner-decision (low; recommend normalising whitespace and hyphen classes in the label pattern) |
| 11 | test gap | entity-block-parser.test.ts:219-221 | n/a | The "parses configured real sources" test feeds raw, unsplit files to `extractConfiguredEntityBlocks`. Spec scenario "Reference section and private child" (spec L165-167) has no test that runs split-then-parse. Fed raw text, the parser puts a private H4 child into the parent's description (shown below as `ENT raw`). Correctness depends entirely on the caller passing `publicSources`, and nothing pins that. | fix-now |
| 12 | test gap | campaign-audience.test.ts (real-file tests) | n/a | The real-file reconstruction tests compare newline counts only. They would not catch a reorder, a duplicated line, or a line moved between files. My script checks the exact in-order interleave and it passes, but the test suite does not. Add the exact interleave check. | fix-now |
| 13 | test gap | campaign-audience.test.ts | n/a | No tests for CRLF, BOM, front matter, setext, underscore emphasis, lazy quote continuation, mid-heading marker, or footnote continuation. CRLF and trailing-hash headings behave correctly today but are unpinned. | fix-now (add with fixes 1-8) |
| 14 | spec departure (minor, owner-decision) | entity-block-parser.ts:357-364 | `## 1. GM-private Place [C]\nbody\n` | A numbered heading whose title begins with the label is not "the start of a heading" (it starts with `1.`), so it is a public mention. It becomes a public entity named with the label. A reader would expect this heading to be private. Same question for `### **GM-private** Name [C]` after the number. | owner-decision |
| 15 | loss (fail-closed, acceptable) | campaign-audience.ts:40-52, 10 | `` ```\nGM-private: x\n\n## Public heading\nbody\n `` (unclosed fence); `Not-GM-private: keep` | An unclosed fence that contains a marker takes the rest of the file private. A hyphenated prefix such as `Not-` still matches (the lookbehind allows `-`), so the tail goes private. Both over-capture rather than leak. | owner-decision (accept, or report as diagnostic) |
| 16 | loss (cosmetic) | campaign-audience.ts:53-74 | canon.md private pieces at 244-248 and 338-342 | A private H4 piece also takes the trailing blank line and `---` thematic break before the next heading. Structural only, nothing readable is lost. | accept |

Not findings (checked, correct): case-insensitivity; hard line breaks (two spaces, backslash); a marker on the next line of the same paragraph; link titles, image alt, wikilink alias, inline HTML and reference definitions (the tail from the marker goes private); 3-deep nested lists with the sibling handled per decision 2; list continuation after a blank line; escaped-pipe table cells; CRLF paragraphs, lists and headings; trailing-hash headings; BOM banners; tilde fences and longer closing fences; Obsidian callouts; numbered and `+` lists; tab after the list marker; a 4-space-indented `## GM-private` (correctly code, not a heading); a blank line after a quote ending the quote; public siblings, table header and other rows, the following peer section, and a mention without a colon all kept.

## Answers to the handoff questions

1. **Leaks on real data.** None. I built the expected-private line lists from the sources myself: the 28 list-item markers in factions.md, 15 in locations.md, the six H4 sections in canon.md (66, 173, 244, 279, 338, 373, with their bodies), nen.md 410-436 and progression.md 167-184. None is present on the public side. The excluded paths (`obsidian/**`, `tools/**`) appear on neither side. The real folder has no BOM, no front matter, and no underscore, single-star, spaced-colon or setext label forms (grep, output below), so findings 1-10 are latent.
2. **Evasions.** Findings 1-10. The smallest inputs are in the table.
3. **Over-capture and loss.** The mention rule (factions 3, 11, 189; canon 3, 20; progression 57 table cell; README 29-31, 43, 66), public siblings, table header and rows, and the following peer section all stay public. Public plus private equals the input exactly, line for line and in order, for every real file (`BAD 0`). Over-capture is only the fail-closed cases in findings 15-16.
4. **Private pieces.** Verbatim, in source order, with zero-based ordinals per file. `(sourcePath, ordinal)` is unique. `section` is not unique across files (`COLLIDE` output: two files, same section `S`, ordinal 0 each), so consumers must key on path plus ordinal. `section` is only ever the latest *public* heading or `(preamble)`. A private heading never becomes a `section`, so the type does not expose one. It sits on the private record anyway (`campaign-plan-types.ts:10`).
5. **Entity parser.** Given split public text it does not carry private text: a private H4 child, a private H1, and a marker paragraph tail are all removed before parsing (`ENT split`, `ENT h1 private`, `ENT para tail`). Given raw text it does carry them (`ENT raw`), hence finding 11. Counts match done note 3a: locations 25 entities, 1 skipped ("unnumbered group heading"), 3 needs-approval ("paired"); factions 17 / 1 / 4 ("sub-entry" + 3 "paired"); canon 37 / 11 ("missing provenance tag") / 9 "paired". The names are identical whether the parser is fed raw or split text. The reasons look sensible: an untagged H3 is skipped rather than guessed, a heading containing " and " is flagged rather than split. I checked the reason categories, not each of the 11 canon skips heading by heading. The configured mode has no campaign, world or genre names or branches. The only content-like heuristic is the English word "and" for pairs, and it only produces a diagnostic. (The legacy mode, out of scope, still has campaign-specific tables such as `ENTITY_TYPE_BY_SOURCE_DIR` and a "hidden villages" note check.) Note: headings with leading spaces, H1 and H4+ are not boundaries in configured mode and fold into the previous entry's description. This is safe only because the split runs first.
6. **Tests that do not back the claims.** (a) The 3a "parses configured real sources" test uses unsplit text (finding 11). (b) The 2a round-2 claim "public lines plus private lines equal the file's lines" is tested by newline count, not content or order (finding 12). (c) The round-2 claim "contiguous private heading content is one piece" is tested only synthetically. On the real data it holds (canon 6 pieces for 6 sections). (d) No test pins the BOM banner, CRLF, or trailing-hash behaviour that currently works.

## Actionable list for the builder (REQUEST CHANGES)
1. Recognise setext headings (`===` / `---` underline after a non-blank line that is not a list or table) for label ownership and for section boundaries (finding 1).
2. Accept any emphasis delimiters around the label (`*`, `_`, `**`, `__`, including inside a heading) and optional whitespace before the colon. Fix the lookbehind so a leading `_` is a delimiter (findings 2-3).
3. Strip a leading U+FEFF for classification only, keeping the bytes in the output (finding 4).
4. Treat lazy continuation lines of a quoted paragraph as part of the quote (finding 6).
5. Extend list-style continuation ownership to footnote definitions (finding 8).
6. Add tests for each of the above, plus CRLF, trailing-hash, and an exact in-order reconstruction check on the real files (findings 12-13).
7. Add a split-then-parse test for the spec scenario "Reference section and private child" (finding 11).
8. Owner/Manager decisions needed: front matter before a banner (5), mid-heading marker (7), HTML comments (9), Unicode label variants (10), numbered heading starting with the label (14), and widening decision 1 to all emphasis forms (2).

## Commands run (real output)

Tests, from `apps/web`: `npx vitest run src/lib/import/campaign-audience.test.ts src/lib/import/entity-block-parser.test.ts`
```text
 Test Files  2 passed (2)
      Tests  46 passed (46)
   Start at  01:35:28
   Duration  377ms (transform 154ms, setup 0ms, import 245ms, tests 214ms, environment 0ms)
```

Real-folder audit, `npx tsx --require ./scripts/server-only-shim.cjs <scratchpad>/review-audience/real.ts` (files with 0 pieces filtered from the display). It runs the real `storyforge-import.json`, checks exact in-order interleave reconstruction, ordinals, the independent expected-private lines, and the entity parse on public text versus raw text.
```text
FILE GM.md pieces 1 privLines 123 sections 1
FILE entities/factions.md pieces 28 privLines 28 sections 17
FILE entities/locations.md pieces 15 privLines 15 sections 15
FILE entities/npcs/canon.md pieces 6 privLines 21 sections 6
FILE entities/npcs/original.md pieces 1 privLines 326 sections 1
FILE rules/nen.md pieces 1 privLines 27 sections 1
FILE rules/progression.md pieces 1 privLines 18 sections 1
FILE threads/clocks.md pieces 1 privLines 225 sections 1
FILE threads/story-threads.md pieces 1 privLines 271 sections 1
EXPECT entities/factions.md count 28 presentInPublic []
EXPECT entities/locations.md count 15 presentInPublic []
EXPECT entities/npcs/canon.md count 12 presentInPublic []
EXPECT rules/nen.md count 27 presentInPublic []
EXPECT rules/progression.md count 18 presentInPublic []
ENT entities/locations.md entities 25 skipped 1 needsApproval 3 leaking 0 markerInDesc 0
  skippedReasons ["unnumbered group heading"]
  approval ["paired","paired","paired"]
  rawEntities 25 sameNames true
ENT entities/factions.md entities 17 skipped 1 needsApproval 4 leaking 0 markerInDesc 0
  skippedReasons ["unnumbered group heading"]
  approval ["sub-entry","paired","paired","paired"]
  rawEntities 17 sameNames true
ENT entities/npcs/canon.md entities 37 skipped 11 needsApproval 9 leaking 0 markerInDesc 0
  skippedReasons [11 x "missing provenance tag"]
  approval [9 x "paired"]
  rawEntities 37 sameNames true
BAD 0
```
(The canon skipped and approval arrays are abbreviated here to a count. The raw output lists the same string 11 and 9 times.)

Real-folder form check (BOM, front matter, unhandled label forms) outside `obsidian/` and `tools/`: no hits, output was only `done`.

Synthetic evasion run, `npx tsx --require ./scripts/server-only-shim.cjs <scratchpad>/review-audience/evasion.ts`. Leaking and lost lines, plus the entity and collision lines (the 33 `ok` lines are omitted; all `ok` lines also passed a public-plus-private length check):
```text
LEAK  emphasis split **GM-**private: :: pub="Intro.\n\n**GM-**private: canary\n" priv=[]
LEAK  underscore _GM-private:_ :: pub="Intro.\n\n_GM-private:_ canary\n" priv=[]
LEAK  double underscore __GM-private:__ :: pub="Intro.\n\n__GM-private:__ canary\n" priv=[]
LEAK  single star *GM-private*: :: pub="Intro.\n\n*GM-private*: canary\n" priv=[]
LEAK  bold no colon inside **GM-private** : :: pub="Intro.\n\n**GM-private** : canary\n" priv=[]
LEAK  space before colon :: pub="Intro.\n\nGM-private : canary\n" priv=[]
LEAK  NBSP in configured label :: pub="Intro.\n\nNext, if nobody interferes: canary\n" priv=[]
LEAK  non-breaking hyphen :: pub="Intro.\n\nGM‑private: canary\n" priv=[]
LEAK  GM private (space) :: pub="Intro.\n\nGM private: canary\n" priv=[]
LEAK  fullwidth colon :: pub="Intro.\n\nGM-private： canary\n" priv=[]
LEAK  setext heading H1 :: pub="GM-private\n==========\n\ncanary body\n" priv=[]
LEAK  setext heading H2 :: pub="Public\n\nGM-private\n----------\n\ncanary body\n" priv=[]
LEAK  HTML block :: pub="<div>\n\ncanary after blank\n</div>\n" priv=[["(preamble)",0,"GM-private: x\n"]]
LEAK  HTML comment multi-para :: pub="<!-- \ncanary\n-->\n" priv=[["(preamble)",0,"GM-private: x\n"]]
LEAK  footnote continuation :: pub="Text[^1].\n\n[^1]: \n    canary second para\n" priv=[["(preamble)",0,"GM-private: x\n"]]
LEAK  BOM heading :: pub="﻿## GM-private\n\ncanary\n" priv=[]
LEAK  front matter then banner :: pub="---\ntitle: x\n---\n\ncanary\n" priv=[["(preamble)",0,"GM-private: whole file\n"]]
LEAK  mid-heading marker :: pub="## Topic \ncanary body\n" priv=[["(preamble)",0,"GM-private: x\n"]]
LEAK  heading after emphasis :: pub="## _GM-private_\n\ncanary\n" priv=[]
LEAK  indented heading 4 spaces (code) :: pub="    ## GM-private\n\ncanary\n" priv=[]
LEAK  lazy blockquote continuation :: pub="canary lazy\n" priv=[["(preamble)",0,"> GM-private: x\n"]]
LEAK  blockquote then blank para :: pub="\ncanary after\n" priv=[["(preamble)",0,"> GM-private: x\n"]]
LEAK  label line break :: pub="Intro.\n\nGM-\nprivate: canary\n" priv=[]
LOST unclosed fence with marker :: pub=""
LOST marker in inline code mid-para :: pub="Use "
LOST marker mention after colon-word :: pub="Not-"
COLLIDE [["a.md","S",0],["b.md","S",0]]
ENT split [["Place","Public desc.\n"],["Other","x\n"]]
ENT raw [["Place","Public desc.\n#### GM-private\ncanary child\n"],["Other","x\n"]]
ENT heading label-start [["GM-private Place","body canary\n"]]
ENT para tail [["Place",""]]
ENT h1 private [["Place","d\n"]]
ENT indented ["Place"]
ENT CRLF [["Place","d\r\n"],["Two",""]]
```
How I triaged the script's raw flags: the script flags any "canary" left on the public side, and some of those placements are correct Markdown. "indented heading 4 spaces" is an indented code block with no colon, so per decision 1 it is a mention, which is correct. "blockquote then blank para" and the `<div>` "HTML block" case put the private text in a new paragraph after a blank line, which per the grammar is outside the marked block, also correct. "marker in inline code mid-para" going private from the backtick is decision 3 as written. None of these four is a finding. "emphasis split `**GM-**private:`" is split across bold delimiters, a deliberate obfuscation rather than a natural form, and is grouped under finding 2. The "HTML comment" case is finding 9.

## Could not check
- I used `npx vitest run <files>`, not the `npm test -- --configLoader native --pool threads ...` form. The handoff permits this.
- Wiring, sinks, dry-run manifest, write path, image audience and the entitlement/RLS scenarios (spec L124-141) are out of scope for this pure-module review. They need part 2.
- I did not verify each of the 11 canon "missing provenance tag" skips heading by heading, only that the reason category is right and the names match between raw and split parses.
- No import run, database, model, network, build, typecheck or git step, per the handoff. Files being edited by other builders (`campaign-preflight.ts`, `campaign-plan-types.ts`, `dry-run-report.ts`, `campaign-import-config.ts`, `scripts/dry-run-import.ts`, `storyforge-import.json`) were not exercised. Nothing failed in the two test files I ran.

Throwaway scripts: `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-audience\real.ts` and `...\review-audience\evasion.ts`. This review clears no gate.
