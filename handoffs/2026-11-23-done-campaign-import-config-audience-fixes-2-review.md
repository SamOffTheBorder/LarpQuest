# Review: campaign import, audience split fixes round 2

**Reviewer:** Claude Opus (subagent; did not write the fixes)  **Date:** 2026-11-23
**Reviewed:** `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-2.md` (Builder: Claude Sonnet), against `handoffs/2026-11-23-builder-campaign-import-config-audience-fixes-2.md` and the review `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-review.md`
**Files reviewed:** `apps/web/src/lib/import/campaign-audience.ts` (193 lines), `apps/web/src/lib/import/campaign-audience.test.ts` (214 lines)

## Verdict: REQUEST CHANGES

Items 12, B, C and the blank-run part of E are closed. A is only partly closed. The case the builder skipped and sent to the owner is the rest of finding A: the earlier review named it ("a second body paragraph followed by `---`"). It is also wider than the done note says. Any private heading followed by a blank line, then a paragraph, then `---` or `===` leaks that paragraph, and a blank line after a heading is the usual way to write one. The handoff says ambiguous text fails closed, so this is fix-now, not an owner decision. No regression on public text, and the real-file counts hold.

## Ranked findings

| # | Severity | Mark | Where | Finding |
|---|---|---|---|---|
| 1 | High (leak, rest of A) | fix-now | `campaign-audience.ts:57-61` (`sectionEnd`); the keep test at `campaign-audience.test.ts:173-178` | The new guard stops a setext candidate from ending a private section only when the candidate starts on the line straight after the heading or straight after other body text. After any blank line it still ends the section, so the paragraph and its underline go public. My cases that leak: `#### GM-private\n\ncanary\n---` (blank line after the heading, the common style); `## GM-private\nfirst\n\ncanary\n---`; the same with `===`; a private setext section whose second paragraph is underlined; and a blank line made only of spaces. Under CommonMark all of these are setext headings, just as the no-blank form is, so the blank line does not make them less ambiguous. The builder's rule draws its line where the syntax has none. **Fix:** inside a private section, let only an ATX heading of the same or higher level (or end of file) end it, which means removing the setext branch at L57-61. Then change the keep test at L173-178 so it expects `Next`/`neighbour` after a private section to stay private until the next ATX heading. **Cost:** a public section that starts with a setext heading right after a private section becomes private: too much goes private, which is the safe direction. **Real data:** the earlier review found no setext underline under a non-blank line in `HunterXHunterLarp/`, so neither the fix nor the leak changes today's split. The Manager should approve the keep-test change along with the fix, because that test currently pins the leaking behaviour. |
| 2 | Low | owner-decision (item 10 family) | `campaign-audience.ts:10` | `****GM-private****: x` (four emphasis characters) is still public, because both sides allow `{0,3}`. This is contrived, and the handoff asked for "up to 3". |
| 3 | Low | owner-decision | `campaign-audience.ts:11` | `## GM-privates` (a plural or suffix) stays public under `(?![\p{L}\p{N}])`. This is the intended trade-off that keeps `GM-privateer`/`GM-privately` public. Listed so the owner knows. |
| 4 | Trivial | fix-now (cleanup, with item 1) | `campaign-audience.test.ts:52` | `priv` is computed and never used, left over from the newline count. Harmless; typecheck passes. |

## Question by question

**1. Are A, 12, B/C and E (blank run) closed?**
- **A:** partly. All forms with no blank line now stay private and pass the exact interleave check: h4 or h2 with `---`, h2 with `===`, a multi-line paragraph, CRLF, a body after a sub-heading, a body after a closed fence, a private setext section with `===`, and a 3-space underline. Forms with a blank line still leak (finding 1).
- **12:** closed. L53 and L113 now call `interleaves(input, pub, pieces)`. That is a line-exact check that the input equals the public text with each private piece put back in order, and it runs over every selected real file.
- **B:** closed. `***x***:`, `***x:***`, `__*x*__:`, `*__x__*:`, `**_x_**:` and `_**x**_:` stay private in paragraphs, lists, quotes and table rows, and so do the heading forms (`## __*x*__`, `## _**x**_ notes`) and the triple-emphasis custom label. Only the four-character form leaks (finding 2).
- **C:** closed. These headings now stay private: label followed by `/`, `(`, an em dash, a curly apostrophe, `:`, `_`, `.`, `,` or `-`; `**GM-private's** notes`; the setext full-stop form; the custom label followed by `.`; lowercase.
- **E (blank run):** closed. These stay private: a blank run of lines containing only spaces or tabs, a tab continuation after 2 blank lines, a CRLF blank run, and a second continuation after a blank run. A footnote followed by blank lines and then an unindented paragraph stays public, which is correct.

**2. New regressions?** None found. These all stay public:
- `GM-privateer log` heading, `GM-privately`, and `The GM-private's notes are kept.` (no colon);
- `## Notes on GM-private.`;
- the paragraph after a footnote's blank run;
- a private h4, a blank line, `---`, then `#### Next`;
- a private section, then an ATX heading;
- a private h2, a blank line, then `Next\n===`;
- a public paragraph followed by `---`.

Every case passes the interleave check. The earlier `real.ts` prints `BAD 0`. The `split then configured parse` test asserts `[25,1,3]`, `[17,1,4]` and `[37,11,9]` and passes.

**3. Was the skipped case right to go to the owner?** No. See finding 1. It belongs to finding A, it fails open, and it covers the first body paragraph of any private heading written with a blank line under it. The only cost of fixing it is over-privatizing setext-headed public sections, and the handoff's fail-closed rule already decides that trade. The keep test that conflicts with the fix pins fail-open behaviour, so changing it is part of the fix.

**4. Were the owner items left alone?** Yes:
- **D:** `> > GM-private: x\n> canary` still leaks, and the "nested quote" test (L75, L84) is unchanged.
- **2-space footnote:** still leaks.
- **Double BOM before a heading:** still leaks. A double-BOM banner is private, through `trimStart`; that is earlier behaviour, not a change in this round.
- **Code-span heading:** still leaks.
- **Escaped hyphen:** `GM\-private:` still leaks.
- **Definition-list style:** still leaks.
- **Items 5, 7, 9, 10 and 15:** the earlier `evasion.ts` gives the same LEAK/LOST results as the last review: front matter, mid-heading marker, HTML block/comment, NBSP/non-breaking hyphen/space/fullwidth colon/label line break, unclosed fence, `Not-`.
- **Items 14 and 16:** no related code changed.
- **Other files:** `entity-block-parser.ts` was not touched, as the done note says. Its tests pass and the grep is clean.

## Commands (real output, from `apps/web`)

```
npx vitest run src/lib/import
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web
 Test Files  23 passed (23)
      Tests  304 passed (304)
   Duration  5.68s (transform 1.82s, setup 0ms, import 4.57s, tests 6.63s, environment 2ms)
vitest exit=0

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
exit=0

grep -i -n "hunter\|naruto" src/lib/import/campaign-audience.ts src/lib/import/entity-block-parser.ts
(no output) grep exit=1

npx vitest run src/lib/import/entity-block-parser.test.ts -t "configured parse"
 Test Files  1 passed (1)
      Tests  2 passed | 23 skipped (25)
```

(COUNTS console lines from the real-file test are filtered out above; they name campaign file paths only.)

Adversarial run (`npx jiti` on the scratch script with the `@/` alias set to `apps/web/src/`): 39 leak cases and 11 keep cases.
```
PRIV IL-ok  A h4 no blank ---          (and 7 more A no-blank forms: all PRIV IL-ok)
LEAK IL-ok  SKIP blank after heading then para ---
LEAK IL-ok  SKIP 2nd para ---
LEAK IL-ok  SKIP 2nd para ===
LEAK IL-ok  SKIP setext section 2nd para ---
LEAK IL-ok  SKIP whitespace-only blank
PRIV IL-ok  B ... (9 forms)            LEAK IL-ok  B 4 stars (contrived)
PRIV IL-ok  C ... (11 forms)           LEAK IL-ok  C plural (contrived)
PRIV IL-ok  E ... (4 forms)            LEAK IL-ok  E 2-space (owner)
KEEP IL-ok  (all 11 keep cases)
NOT-AS-HOPED 8
```
The 8 are the 5 SKIP leaks (finding 1), the 4-star case, the plural case and the 2-space owner case.

## Scratch evidence

None of it was written to the repo:
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-fixes-2\adv2.ts`: my cases, with the interleave check.
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-fixes-2\owner.ts` and `owner3.ts` (same folder): checks on the owner items.
- The earlier `review-audience\evasion.ts` and `review-audience\real.ts`, re-run.

## Not done

I edited no code and ran no database, model, network or build step. I ran no git command and read no `.env` file. This note quotes no GM-private campaign text.

## Next (for the Manager)

Send finding 1 (and the cleanup in finding 4) back to a Builder other than Claude Opus. The handoff should allow the keep-test change at `campaign-audience.test.ts:173-178`. Put findings 2 and 3 in the owner's item 10 list alongside D, the 2-space footnote, the double BOM, the code-span heading and the escaped hyphen.
