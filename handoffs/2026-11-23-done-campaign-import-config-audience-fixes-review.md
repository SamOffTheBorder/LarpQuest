# Review: campaign import, audience split fixes (privacy review part 2)

**Reviewer:** Claude Opus (subagent; did not write the fixes)  **Date:** 2026-11-23
**Reviewed:** `handoffs/2026-11-23-done-campaign-import-config-audience-fixes.md` (Builder: Claude Sonnet)
**Files reviewed:** `apps/web/src/lib/import/campaign-audience.ts` (187 lines, untracked), `campaign-audience.test.ts`, `entity-block-parser.test.ts`

## Verdict: REQUEST CHANGES

The ten forms the review marked fix-now are now closed for the inputs the review listed, and for most of my own variants of them. On the real data the split output is unchanged and the counts hold. Two problems block approval:

1. The new setext rule reopens a leak the old code did not have (finding A).
2. Test gap 12 is still open, although the builder's note says it is closed.

Neither problem affects the real campaign files today (see "Real data" below), so the import that already ran does not need a re-check.

## Ranked findings

| # | Severity | Mark | Where | Finding |
|---|---|---|---|---|
| A | High (regression) | fix-now | `campaign-audience.ts:57-59` (`sectionEnd`) | A private ATX or setext section leaks its body when the body paragraph is followed directly by `---` or `===` with no blank line between. Example input: `#### GM-private\ncanary\n---`. `sectionEnd` reads `canary\n---` as a setext H2 that closes the H4 section. The private piece ends up as the heading line alone, and the body plus the rule go to public text. The same happens with h2, with h3 followed by `===`, with a second body paragraph followed by `---`, and with a setext-H2 private section. My old-code reconstruction kept all of the ATX cases private, so this is new fail-open behaviour. Strict CommonMark would parse that line as a sibling heading, but the handoff says ambiguity fails closed. GMs plausibly write it: real private H4 sections in canon.md are already followed by a `---` rule, with a blank line in between today. Fix: inside a private section, do not let a setext candidate end the section unless a blank line comes before the paragraph, or simply keep the private section running until an ATX heading, end of file, or a setext heading that comes after a blank line. Add a regression test. |
| 12 | Medium (test gap, misreported) | fix-now | `campaign-audience.test.ts:53`, `:113` | The two real-file reconstruction tests still compare newline counts: `split('\n').length` at L53 and `match(/\n/gu)` at L113. The `interleaves` helper (L9-20) is used only for the synthetic leak cases (L156). The note's line "The newline-count assertion is gone. This holds for the real files." is wrong. The reconstruction itself does hold: my own interleave check over the real files found it exact. But no test pins it. |
| B | Medium | fix-now (within the widened scope) | `campaign-audience.ts:10`, `:11` | Triple or mixed emphasis is still public: `***GM-private***: x`, `**_GM-private_**: x`, `_**GM-private**_: x`, `## ***GM-private***`, `## **_GM-private_**`. Cause: the `[*_]{0,2}` limits. Allowing `[*_]{0,3}` covers these. |
| C | Medium | fix-now | `campaign-audience.ts:11` | A heading that starts with the label and continues with punctuation stays public. Examples: `## GM-private's notes`, `GM-private.`, `GM-private/notes`, `GM-private(notes)`, `GM-private—notes`, `GM-private, X`, `GM-private-notes`, and the setext form of the apostrophe case. Cause: the lookahead `(?=[*_]\|\s\|:\|$)`. Suggested fix: `(?![\p{L}\p{N}])`, which still keeps `GM-privateer` public. The old code had the same leak (apostrophe, period and comma), so this is not a regression. It is the same family as item 1, though, and the fix is one regex. |
| D | Medium | owner-decision (or fix-now together with a test change) | `campaign-audience.ts:135`; `campaign-audience.test.ts:75`, `:82` | Partial-depth lazy continuation: in `> > GM-private: x\n> canary`, the line `> canary` stays public. Under CommonMark it continues the inner private paragraph. The old code behaved the same way, and the round-2 'nested quote' test pins it as public. Failing closed would mean changing that test, which needs a decision. |
| E | Low | fix-now (blank run); owner-decision (2-space) | `campaign-audience.ts:168`, `:169` | Footnote continuation leaks in two cases. (1) Two or more blank lines before an indented continuation: L168 looks only one line ahead, so skipping the whole blank run fixes it. (2) A 2-space-indented continuation: L169 needs 4. GFM's rule here is not settled, so failing closed would mean accepting 2. |
| F | Low | owner-decision (item 10 family) | n/a | Contrived cases that still leak: a double BOM; the label, then a newline, then `: ...` (definition-list style); a heading made of a code span, ``## `GM-private` ``; an escaped hyphen, `GM\-private:`. |

## Acceptance checks

**(1) Fix-now leaks closed.** Yes for every input the review listed. My variants (`fixes-adv.ts`, 60 leak cases and 11 keep cases) all pass these forms:
- setext with `=` or `-` underlines, a bold label, a two-line label, a 3-space underline, CRLF, BOM, and a setext heading after a list;
- single `*`, `_` and `__` emphasis in paragraphs, lists, tables and quotes;
- a tab or several spaces before the colon, in a paragraph and in a heading;
- a BOM before a list, a quote, a mid-file heading, an underscore banner or a fence;
- lazy continuation at depth 0, on a second quote line, after a `>` blank line, after callouts, before tables, after an inline tail, and on an indented line;
- footnotes with a lazy line, a tab continuation, the marker in a continuation, an inline tail, underscore emphasis, or a 3-space indent.

Every passing case also passed the exact interleave reconstruction; none failed it. All 11 keep cases stay public:
- the next footnote definition, and a paragraph after a blank line;
- a list after a private quote, and a public quote after a private quote;
- a public setext heading, and a thematic break;
- a private setext section stopping at an ATX heading, and a private H4 section stopping at a setext H2;
- the mentions `GM-privateer:` and `_GM-private_` with no colon;
- front matter.

The exceptions are findings A through F.

**(2) No regression on the real data.** The previous reviewer's `real.ts`, run on the new code, prints BAD 0, an exact reconstruction, and the same private pieces and line counts as before the fix. Counts hold: locations 25/1/3, factions 17/1/4, canon 37/11/9. These counts are also asserted by the new `split then configured parse` block. On synthetic input, finding A is a regression.

**(3) Owner-decision items 5, 7, 9, 10, 14, 15 and 16 were left alone.** The previous reviewer's `evasion.ts` gives the same LEAK and kept results for these as before:
- item 10: NBSP, non-breaking hyphen, `GM private`, fullwidth colon, a line break inside the label;
- item 9: HTML block and HTML comment;
- item 5: front matter before the banner;
- item 7: a marker in the middle of a heading;
- item 15: unclosed fence and `Not-` prefix behaviour, unchanged.

**(4) Would the tests catch a regression?** Partly. Each fixed form has a test from its smallest input, and the split-then-parse test covers item 11. But:
- the real-file reconstruction is not pinned line by line (finding 12);
- nothing tests A, B or C;
- the 'nested quote' test pins the fail-open behaviour in D.

## Real data: do any fixed forms occur?

No. I scanned the 30 `.md` files under `HunterXHunterLarp/`, excluding `obsidian/` and `tools/`, and found:
- no BOM;
- no setext underline under a non-blank line (so finding A cannot trigger today);
- no footnote definitions;
- no lazy line after a quote;
- no form of a private label other than the plain `**Label:**`: no `_`, `__`, single `*` or `***` emphasis, no spaced colon, and no heading that starts with a label.

The forms the fix closed were all latent. The import that ran tonight with the pre-fix code split these files exactly as the new code does. It needs no re-check.

## Commands (real output, from `apps/web`)

```
npx vitest run src/lib/import
 Test Files  23 passed (23)
      Tests  288 passed (288)
   Duration  5.80s

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
exit=0

grep -i -n "hunter\|naruto" src/lib/import/campaign-audience.ts src/lib/import/entity-block-parser.ts
(no output) grep exit=1
```

Real-file form scan (find/grep/od over `HunterXHunterLarp`):
```
files: 30
BOM:
SETEXT (non-blank line then === or --- line):
FOOTNOTE defs:
LABEL non-plain-bold forms:
```

Read-only `git status` shows `entity-block-parser.ts` as modified relative to HEAD (+259/-20). That diff includes earlier rounds of this change, so I could not attribute it to this fix. The builder says it did not touch that file, and its tests pass.

## Scratch evidence

All of it is in the scratchpad; none was written to the repo:
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-audience\fixes-adv.ts`: my adversarial cases with the interleave check.
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-audience\real.ts` and `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-audience\evasion.ts`: the previous reviewer's scripts, re-run on the new code.
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-fixes\old.ts` and `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-fixes\adv-old.ts`: the old-code reconstruction, and my cases run against it. This is how A was confirmed as a regression and C and D as pre-existing.

## Not done

I edited no code and ran no database, model, network or build step. I ran no git command that changes anything and read no `.env` file. This note quotes no GM-private campaign text.

## Next (for the Manager)

Send A, 12, B, C and the blank-run part of E back to the Builder. Put D, the 2-space part of E, and F to the owner.
