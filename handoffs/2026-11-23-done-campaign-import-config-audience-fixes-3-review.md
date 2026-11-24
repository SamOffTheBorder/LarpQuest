# Review: campaign import, audience split fixes round 3

**Reviewer:** Claude Opus (subagent; did not write the fix)  **Date:** 2026-11-23
**Reviewed:** `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-3.md` (Builder: Claude Sonnet), against `handoffs/2026-11-23-builder-campaign-import-config-audience-fixes-3.md` and finding 1 of `handoffs/2026-11-23-done-campaign-import-config-audience-fixes-2-review.md`
**Files reviewed:** `apps/web/src/lib/import/campaign-audience.ts` (189 lines), `apps/web/src/lib/import/campaign-audience.test.ts` (224 lines), the count test at `apps/web/src/lib/import/entity-block-parser.test.ts:243-255`

## Verdict: APPROVE

Finding 1 is closed. `sectionEnd` (`campaign-audience.ts:47-62`) now ends a private section only at an ATX heading of the same or a higher level outside a fence (L55-56), or at the end of the file. The setext branch is gone. All 23 of my adversarial leak cases stay private, all 8 keep cases stay public, and every case passes the line-exact interleave check. The keep test was changed as the Manager decided. The owner items behave as they did before. Nothing below blocks approval.

## Ranked findings

| # | Severity | Mark | Where | Finding |
|---|---|---|---|---|
| 1 | Low (process) | fix-now (note only, no code) | done note, "Checks" | The handoff said "Show both runs". The note summarises the before-run ("5 failed / 61 passed") instead of pasting it, and gives no counts output. The fact itself holds up: the 4 new cases are the cases the round-2 review recorded as leaking (`SKIP` lines in that review), and the changed keep test pinned the old behaviour. So this is a gap in the evidence, not in the code. I checked the counts myself (below). |
| 2 | Trivial | fix-now (optional cleanup) | `campaign-audience.ts:54-58`; comment at L46 | After the setext branch was removed, `else if (!fence) { ... }` holds only the heading check and a trailing comment, and the L46 doc comment does not mention fences. The behaviour is correct, so this is cosmetic. Leave it unless the file is touched again. |
| 3 | Info | owner-decision (already accepted) | `campaign-audience.test.ts:172-179` | The accepted trade works as described: a setext-headed public section right after a private section now goes private until the next ATX heading. My round-2 script's keep case `private h4 then setext H2 after blank` now reports `SWALLOWED`, which is the intended fail-closed result. No real file has a setext underline, so today's split does not change (the counts and interleave checks hold). |
| 4 | Low | owner-decision (carried over, unchanged) | `campaign-audience.ts:10-11` | The 4-star label and `GM-privates` still leak, as before. Neither was touched, as the handoff required. |

## Question by question

**1. Is finding 1 fully closed?** Yes. My cases (`scratchpad/review-fixes-3/adv3.ts`). Every one of them is `PRIV IL-ok`:
- a blank line after an h4, then `---` or `===`;
- a second paragraph on top of `---` or `===` under an h2;
- a whitespace-only blank line;
- a second paragraph under a private setext section; a private `===` section with an `===` paragraph under it;
- CRLF with a blank line, CRLF with a whitespace-only blank line, CRLF at the end of the file with no final newline;
- the end of the file with no trailing newline; the end of the file with no underline at all;
- nested headings: a private h3 inside a private h2, and then an h4 with a setext paragraph; a lower ATX sub-heading inside a private h2; a public-looking h3 sibling inside a private h2;
- several underlines in a row; a `* * *` thematic break;
- an underline after a closed fence; a `# fake` heading inside a fence (it does not end the section);
- a 3-space-indented `---`; a private h1 with a setext h2 below it; the custom-label heading; a BOM heading with a blank line.

The fence-aware loop also fails closed: an unclosed fence inside a private section keeps everything to the end of the file private.

**2. Any regression?** None. These all stay public (`KEEP IL-ok`):
- an ATX heading at the same level, or a higher level, ends the section (also with CRLF);
- public setext text before a private section;
- a public setext heading followed by a paragraph and `---`;
- a public ATX heading after nested private headings;
- a document with plain `---`/`===` rules and no private text.

A `## Fake` heading inside a fence correctly does not end the section, and the `## Real` heading after it does. The real-file reconstruction is exact line for line. `interleaves(...)` runs over the 6 named files (`campaign-audience.test.ts:52`) and over every selected real Markdown file (`:112`), and both pass. The counts are asserted at `entity-block-parser.test.ts:255` (`[25,1,3]`, `[17,1,4]`, `[37,11,9]`) and that test passes (run below).

**3. Keep test done as the Manager decided?** Yes. `campaign-audience.test.ts:172-179` is renamed "fails closed ... (changed from keep, round 3)". It now asserts:
- a setext `Next` after a private setext section stays private (L173-174);
- a setext `Next` after a private ATX section stays private (L175-176);
- an ATX `## Next` still ends the section (L177-178).

The 4 required new cases are at L180-188. The unused `priv` is gone from the real-file loop (L51-53). The done note records why the keep test changed.

**4. Owner items left alone?** Yes. I re-ran the round-2 scripts:
- `LEAK` for: D (partial-depth lazy), the 2-space footnote, the code-span heading and the definition-list style;
- the escaped-hyphen paragraph `GM\-private:` still leaks (`owner3`: no private piece);
- a double-BOM banner is private, as it was before this round;
- the 4-star label and the plural still `LEAK`.

These match the round-2 review. The diff touched only `campaign-audience.ts` and its test. `entity-block-parser.ts` was not touched this round: its earlier uncommitted changes are from prior rounds, and its tests pass.

**Grep.** The module has no hits. The test file's two hits are the pre-existing path strings `'../../HunterXHunterLarp'` at L49 and L100, which read the real files. Nothing else.

## Commands (real output, from `apps/web`)

```
npx vitest run src/lib/import            (COUNTS/stdout lines filtered; they name campaign file paths only)
 RUN  v4.1.10 C:/Users/blaze/OneDrive/Desktop/Projects/LarpQuest/apps/web
 Test Files  23 passed (23)
      Tests  308 passed (308)
   Start at  03:14:09
   Duration  5.77s (transform 1.98s, setup 0ms, import 4.90s, tests 6.92s, environment 2ms)
vitest exit=0

npx vitest run src/lib/import/entity-block-parser.test.ts -t "configured parse"
 Test Files  1 passed (1)
      Tests  2 passed | 23 skipped (25)
exit=0

npm run typecheck
> web@0.1.0 typecheck
> tsc --noEmit
typecheck exit=0

grep -i -n "hunter\|naruto" src/lib/import/campaign-audience.ts
(no output) grep module exit=1

grep -i -n "hunter\|naruto" src/lib/import/campaign-audience.test.ts
49:  const inputs = Object.fromEntries(paths.map(path => [path, readFileSync(resolve(process.cwd(), '../../HunterXHunterLarp', path), 'utf8')]));
100: const root = resolve(process.cwd(), '../../HunterXHunterLarp');
grep test exit=0
```

Adversarial run (jiti with the `@/` alias, `scratchpad/review-fixes-3/runner.cjs adv3.ts`):
```
PRIV IL-ok  (23 leak cases, all listed above)
KEEP IL-ok  (8 keep cases)
NOT-AS-HOPED 0
```
Round-2 `adv2.ts` re-run: `NOT-AS-HOPED 4`. These are the 4-star case, the plural, the 2-space footnote and `SWALLOWED private h4 then setext H2 after blank` (the accepted trade in finding 3). All 5 earlier `SKIP` leaks now report `PRIV`.

## Scratch evidence (not in the repo)

The full paths are below:
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-fixes-3\adv3.ts`
- `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\review-fixes-3\runner.cjs`
- I also re-ran `review-fixes-2\adv2.ts`, `owner.ts` and `owner3.ts` (in the same scratchpad).

## Not done

I edited no code and ran no database, model, network or build step. I ran no git command that changes anything: only `git status` and `git diff --stat`, both read-only. I read no `.env` file, deleted nothing, and quote no GM-private campaign text.

## Next (for the Manager)

Close finding A. Findings 1 and 2 are optional and do not need another round. The owner list for item 10 is unchanged: the 4-star label, `GM-privates`, D, the 2-space footnote, the double BOM, the code-span heading and the escaped hyphen.
