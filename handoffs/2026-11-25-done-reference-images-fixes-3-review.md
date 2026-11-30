# Review: reference-image fixes, round 3 (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-fixes-3.md`.

## Verdict: REQUEST CHANGES (small, contained)

The cut rule is the right design, and it closes all 30 round-2 layouts. Findings 6 and 8 are done properly, and the tests are real. But 15 new made-up layouts still return an image whose reference sits on or after the first line a reader would see as "secret", with `skipped: false`. They fall into two groups, and each has a fix of a few lines (sketched and probed below). One group is a self-inflicted line-splitting bug. The other is markup that splits the word, which the normaliser does not strip.

## Findings (ranked)

1. **fix-now (privacy).** `apps/web/scripts/import-reference-images.mjs:31` (`LINE_BREAK`). The note is split on `\u2028 \u2029 \u0085 \v \f` as well as on CR/LF. CommonMark and Obsidian break lines only on LF, CR and CRLF, so these characters sit *inside* one rendered line. By splitting on them, the script puts an image and the word on "different lines" when the file has them on the same line, and the image comes back:
   - `# Title ![[hidden.png]] \u2028 secret`: the cut lands on the second fragment, and the backtrack stops at the ATX fragment, so the image is imported.
   - `![[hidden.png]]\u2028\u2028Secret notes` and the same with `\v\v`: the empty fragment stops the paragraph backtrack.
   - `# T ![[hidden.png]]\u0085secret`.
   Fix: `const LINE_BREAK = /\r\n|\r|\n/;` (normalizeForSecret already turns `\u2028/\u2029` into spaces, so they would then be caught on the line).
2. **fix-now (privacy).** `:52-64` (`normalizeForSecret` / `mentionsSecret`). The word can be split by markup that renders as nothing, or only as link text, and these markers are not stripped:
   - Obsidian inline comment: `## Se%%x%%cret`, `## Se%%%%cret`.
   - Link text: `## [Se](#)cret`, `## [[Se]]cret`, `## [[note|Sec]]ret`.
   - Named entities missing from the 19-entry map: `## Se&ZeroWidthSpace;cret`, `## Se&NoBreak;cret`. Unknown named entities are left as literal text.
   - A tag or comment with `>` inside it: `## Se<b title=">">cr</b>et`, `## Se<!-- a>b -->cret`. The `<[^>]*>` strip ends at the first `>`.
   Fix (probed in `fixidea.mjs`; catches all 9 and leaves "She uses credit" and "Ferry notes" alone): add a third test in `mentionsSecret` on a letters-only skeleton. Drop unknown named entities, `%%…%%` (to the end of the line if unclosed), `<!--…-->`, quote-aware tags `<(?:[^>"']|"[^"]*"|'[^']*')*>`, link targets `\]\([^)]*\)` and wiki targets `\[\[[^\]|]*\|`. Then run `normalizeForSecret`, strip `[^\p{L}]`, and test `/secret/`. It over-skips more (for example "these cretins"), which is fail-closed and in line with the accepted policy. Add these layouts and finding 1's to the test table.
3. **owner-decision (privacy, low).** Homoglyphs outside the short map still get through: small capitals `## sᴇcʀᴇt`, and named entities for Cyrillic letters (`S&iecy;cret`). The Builder already lists this as open question 3. Recommendation: accept it, since the owner writes these notes. Small capitals (`ᴇ ʀ ᴄ ꜱ ᴛ`) could be added to `LOOKALIKES` at no cost.
4. **owner-decision (design, low).** Footnote definitions render at the bottom of the note. `[^1]: ![[hidden.png]]` above a `## Secret` section that cites `[^1]` is imported, because its source line is before the cut. That is consistent with the rule as written ("reference before the cut"). It is not a parsing bug. Accept it, or cut at the first footnote reference that sits after the cut.
5. **note.** Reference-style images (`![a][r]` with `[r]: hidden.png`) and `<img>` are not parsed at all, so neither order of definition and use can import anything. Fails closed.
6. **note (robustness).** `parseImageRefs` takes about 1.8 s on a pathological 100 KB line (`'![a]('.repeat(20000)`). This is the owner's own files, so it is not a security issue.
7. **note (tests).** The script's `Character` filter (`:229-233`) lives in `main()` and has no test. It is a one-line inline of `isCharacterType`, and it matches the rule by reading.

## Answers to the questions

1. **Leaks on or after the first secret line.** Yes: the 15 layouts in findings 1-3 (probe `probe3.mjs`, made-up strings only). Safe: the setext multi-line case, front matter `tags: [secret]` (skipped), BOM+CRLF, a 200k-character line with the word, `Se\cret`, `Se\*\*cret`, reference-style images (not parsed), HTML comments spanning lines (the comment line itself contains the word, or the word never renders), double- and triple-encoded entities (they over-decode, which is fail-closed), and images in front matter (never imported; an unclosed fence imports nothing). The paragraph backtrack can only move the cut **earlier**: `cut -= 1` in a loop bounded by `cut > 0`, starting from the first match (`:102-105`). It can never move it later. The `probe2.mjs` re-run gives 30/30 safe.
2. **Findings 6 and 8.** Both done. The script selects `type`, keeps `.eq('story_id', ...)` and filters with trim/lowercase/equals `character` (`:229-233`). The `entity-images.test.ts:50-51` mock now returns null when an `.eq('type', ...)` value differs from the row, so the `Character` upload test would fail against the old SQL filter. The loader test `character-refs.test.ts:277-285` (`Character`, ` CHARACTER `) runs on a fake that enforces every `eq` (`:22-30`), so it is real and would fail on `.eq('type','character')`.
3. **Tests fail on old code.** Spot-checked against the Builder's scratchpad copy `old-import.mjs` (I could not verify it matches the committed version without git). `pctOnStartLine`, `htmlBlockDetails`, `entityNumeric`, `cyrillicE`, `setextMultiline` and `mathBlock` all return `hidden.png` on the old code, so those tests fail on it. That is consistent with the Builder's 33 of 61.
4. **Skip line.** `:243` prints only `- <note name>: skipped (possible Secret content)`. Other lines print only the note name, the character name and the image file's basename. No note text is printed.
5. **`chapter-illustration.test.ts`.** Ran 3 times on its own: 39/39 passed each time. The full suite was also clean. It is not reproducibly flaky. The Builder's single failure most likely came from the other Builder editing `imageInsertErrors` (around line 657) mid-run.

## Checks (apps/web, run by me)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
```
exit 0, no errors.

`npm test` (tail):
```
 Test Files  238 passed (238)
      Tests  3175 passed | 2 skipped (3177)
   Duration  13.25s
```

`npx vitest run src/lib/engine/chapter-illustration.test.ts` x3: `Tests  39 passed (39)` each time.

Probes (scratchpad `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`): `probe3.mjs` (22 new layouts, 15 LEAK), `probe2.mjs` (30/30 safe), `oldcheck.mjs` (6/6 fail on old), `fixidea.mjs` (proposed skeleton test catches 9/9).

## Not done

No git, build, database or supabase commands. The script was imported only against inline made-up strings, never run against a folder or database. No `.env*` reads, no campaign folders.
