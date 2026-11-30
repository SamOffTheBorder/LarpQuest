# Review: reference-image fixes, round 4 (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-fixes-4.md`.

## Verdict: REQUEST CHANGES (small, contained)

Round 3 findings 1 and 2 are fixed as specified. All 15 probe3 layouts now skip, probe2 is still 30/30 safe, the tests are real, and the letters-only test causes no false skips on 22,390 lines of project docs. But 13 new made-up layouts still return an image that sits after the rendered word "Secret", with `skipped: false`. They fall into three groups, and one sketched fix of about 20 lines closes all 13 with no new false skips (`fixidea4.mjs`).

## Findings (ranked)

1. **fix-now (privacy).** `apps/web/scripts/import-reference-images.mjs:113-118` (`cutLine`), `:64-76` (`mentionsSecret`). The test runs one line at a time. Markup that spans a line break, with no rendered space, can split the word across two lines, and then neither line matches:
   - `Se<span\n>cret` and `Se<span\ntitle="x">cret</span>`: CommonMark inline HTML may contain a line break.
   - `Se<!--\n-->cret`.
   - `Se%%\nx\n%%cret`: an Obsidian comment, which may also span blank lines.
   Each one is followed by `\n\n![[hidden.png]]`, and the image is imported.
   Fix (probed): when the per-line rule finds no cut, build a skeleton of the whole body after front matter. Strip `%%…%%` and `<!--…-->` across lines (`[\s\S]*?`, or to the end if unclosed), strip quote-aware tags across lines, remove newlines, and test that skeleton. If it says "secret", import nothing. This fails closed, so no line mapping is needed.
2. **fix-now (privacy).** `:73` (the link-target strip in the skeleton). Reference-style link text is not handled. `## [Se][r]cret` renders "Secret" when `[r]` is defined, but the skeleton reads it as "Serrcret". Fix: also strip `\]\[[^\]]*\]`.
3. **fix-now (privacy, consistency).** `:28-32` and `:69` (`NAMED_ENTITIES` and the drop of unknown entities). The skeleton drops unknown named entities, so an entity that renders as a *letter* deletes that letter. The normaliser already folds accents and Greek look-alikes when the character is written directly (`Sécret` and `Sεcret` are tested), but not when it comes from an entity:
   - Accents: `S&eacute;cret`, `S&egrave;cr&egrave;t`, `Se&ccedil;ret`.
   - Greek: `S&epsilon;cret`, `Secre&tau;`.
   - Math letters: `&Sfr;ecret`, `&sopf;ecret` (NFKC already folds the literal characters).
   Fix (probed): resolve entity names by pattern before dropping the rest. `^([a-z])(acute|grave|circ|uml|tilde|cedil|ring|caron|macr|breve|ogon|dot|strok)$` and `^([a-z])(fr|opf|scr)$` map to the base letter. Add a small Greek map (`epsilon epsiv tau rho omicron alpha iota sigma sigmaf`) beside the Cyrillic entries the Builder added. Unknown entities that are left can still be dropped.
4. **owner-decision (privacy, low).** Hidden HTML: `## Se<span style="display:none">zz</span>cret` renders "Secret" if the viewer keeps inline styles, but the script reads it as "Sezzcret". Recommendation: accept it. It is deliberate obfuscation in the owner's own notes, and the only general fix (dropping all text inside tags) would over-skip.
5. **note (robustness).** The new skeleton regexes are quadratic on pathological single lines (about 200 KB of repeated `<!--`: 4.6 s; `[[`: 4.1 s; `<`: 3.1 s; `](`: 1.8 s). They do not hang or crash, and this is the owner's own files. This is the same class as round 3 finding 6.
6. **note (tests).** `import-reference-images.test.ts:153-157`: the over-skip test covers only two phrases. My corpus check shows the real rate is fine (below). When findings 1-3 land, add their 13 layouts to the round-3 table as `skipped: true`, and add a line pair such as `use\nCrete` to show what the whole-note fallback accepts.

Owner decisions 3 and 4 from round 3 are unchanged. `footnoteAbove` in probe3 is still imported, which is the accepted footnote rule.

## Answers to the questions

1. **probe2 / probe3.** probe2: 30/30 safe. probe3: all 15 targeted layouts give `ok` (`skipped: true`), plus `setext`, `fmTag`, `bomCrlf`, `longLine`, `backslash` and `escapedStar`. The only `LEAK` line is `footnoteAbove`, which is round-3 owner decision 4 and not a regression. ReDoS lines: 323 ms and 2208 ms (unchanged class).
2. **New leaks.** 13, listed in findings 1-3 (probe `probe4.mjs`, made-up strings only); finding 4 is a 14th that I recommend accepting. None of them exploits a flaw in the letters-only test itself: stripping only removes characters, and the first two tests still run. They are word splits the test cannot see (across lines, reference links) and entities that resolve to letters it drops. The new regexes do not crash. They are slow only on pathological lines (finding 5).
3. **Over-skip.** Acceptable. Of 22,390 non-blank lines in `docs/docs` and `openspec` (436 files), the old two tests match 150. The letters-only test adds **0** further skips. On hand-picked adversarial phrases it skips word joins such as "these cretins", "House Crete", "the parsec returns" and "sec. ret.", which is fail-closed and rare in real prose. The whole-note fallback sketched for finding 1 adds 0 false skips over the same 436 files (383 kept before, 383 after).
4. **Tests real.** Yes. The 15 round-3 layouts assert `{ refs: [], skipped: true }` exactly. Each one leaked on round-3 code (round 3 probe3: 15 LEAK), so each would fail there. I checked the bytes of `lsSameLineAtx` and `lsSameLinePara` (`:141-142`): they contain real U+2028 characters, not spaces, so they test what they claim. `vtSameLinePara` uses the `\v` escape. The `.d.mts` needed no change.

## Checks (apps/web, PowerShell, run by me)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit

exit=0
```

`npx vitest run import-reference-images`:
```
 Test Files  1 passed (1)
      Tests  84 passed | 1 skipped (85)
   Duration  180ms (transform 35ms, setup 0ms, import 53ms, tests 14ms, environment 0ms)
exit=0
```
(The skipped test is the symlink test, which needs extra rights on Windows.)

Probes (scratchpad `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`): `probe2.mjs` (30/30 safe), `probe3.mjs` (15/15 targeted ok), `probe4.mjs` (14 new leaks, the over-skip phrase list and the timing checks), `overskip4.mjs` (corpus: 0 new false skips), `fixidea4.mjs` (the fix sketch catches 13/13, with 0 new false skips over 436 notes).

## Not done

No git, build, database or supabase commands. The script was imported only against inline made-up strings, and against project docs and openspec markdown for the over-skip count, never run against a folder or database. No `.env*` reads, no campaign folders.
