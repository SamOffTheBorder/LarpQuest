# Review: reference-image fixes, round 6 (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-fixes-6.md`.

## Verdict: REQUEST CHANGES (small, contained)

Review-5 findings 1-3 are in the real file, and the 8 probe5 layouts skip. probe4, probe3 and probe2 are unchanged (only the accepted `displayNone` and `footnoteAbove` cases import). Over-skip is still 0 new on the 436-file corpus. The tests are real and pass. But the finding-2 regex I proposed in review 5 was too narrow. Applied as written, it reopens two kinds of raw HTML that the old `<[^>]*>` used to strip, so this is a regression from my own sketch. The new wildcard also over-skips ordinary prose that uses entities like `&mdash;`. A sketch of about 6 changed lines closes all of it with no corpus change (`scratchpad/r6rev/makefix6.cjs` builds `fix6.mjs`).

## Findings (ranked)

1. **fix-now (privacy, regression).** `apps/web/scripts/import-reference-images.mjs:79` (`stripMarkup` tag regex). Two gaps:
   - **`<` inside a quoted attribute value.** `"[^"<]*"` and `'[^'<]*'` reject a `<` inside quotes, but CommonMark allows any character except the closing quote there. Leaks: `## Se<span title="<">cret`, `## Se<span title='<'>cret`, `Se<b title="a<b">cret` (paragraph), and `Se<b title="a<b"\n>cret` (across lines).
   - **Processing instructions, declarations and CDATA** are CommonMark raw HTML too, and the browser hides them. The new regex needs a letter after `<`, so it leaves them in place. Leaks: `## Se<?x?>cret`, `## Se<!X y>cret`, `## Se<![CDATA[x]]>cret`, `Se<?x\n?>cret`.
   All 8 imported `hidden.png` in `r6rev/probe6.mjs`. Before round 6, `<[^>]*>` stripped all of them.
   Fix (probed): `"[^"]*"|'[^']*'` in the tag regex, plus one more strip step `.replace(/<\?[\s\S]*?\?>|<![A-Za-z][^>]*>|<!\[CDATA\[[\s\S]*?\]\]>/g, '')`. Cost: pathological input slows down (100 KB of `<?`: 0.66 s; 50k lines of `<!a`: 3.4 s, versus under 0.1 s now). That is the same class as the accepted `[[` cost, and realistic notes are unchanged (327 KB: 53 ms).
2. **fix-now (privacy, low).** `:86` (`SKEL`), answering question 2. `(?! {2})` only rejects two wildcards at the **start** of the match. Two unmapped look-alike entities that start the word therefore leak: `## &dscy;&varepsilon;cret`. Two wildcards in the middle or at the end still skip (`S&varepsilon;&xyz;ret`, `Secr&varepsilon;&xyz;`), which over-skips and fails closed. The comment at `:85` ("two in a row never match") is wrong for those. Fix (probed): also map `dscy` (to `ѕ`, at `:30`) and `varepsilon`/`straightepsilon` (to `e`, at `:65`). The wildcard then covers only names nobody has listed, and the 3 names from review 5 no longer depend on it.
3. **fix-now (over-skip, new).** `:66-73` together with `:28-32`. Every named entity that is not in `NAMED_ENTITIES` now becomes a wildcard, including common punctuation. `lettersOnly` drops spaces, so a word ending in "s"/"se" plus a punctuation entity plus a word starting "cret"/"ret" spells s?cret. All of these now count as "secret" (before round 6 they did not): `Close &mdash; return later`, `use &rarr; retry`, `Raise &times; return`, `Pause&hellip; retreat`, `house &middot; retainer`, `the ages &ndash; Cretan`, `Glass &hellip; Crete`. The corpus could not show this, because none of its 449 doc/openspec/gm-rules files has a named entity (`r6rev/entcorpus.mjs`: `entLines: 0`). It breaks "nothing new over-skipped" for notes pasted from the web. It also affects `vault-universe.ts`, which would move text after such a line to private. Fix (probed): add the common punctuation and symbol entities to `NAMED_ENTITIES`, mapped to their real characters: mdash, ndash, hellip, rarr, larr, harr, uarr, darr, times, divide, middot, bull, deg, copy, reg, trade, laquo, raquo, lsquo, rsquo, ldquo, rdquo, minus, sect, para, plusmn, emsp, ensp, thinsp. Map each one to a non-letter: in my first draft `darr: 'v'` added a letter.
4. **owner-decision (privacy, low, existed before round 6).** Raw Unicode look-alikes that are not in `LOOKALIKES` (`:23-27`) and that NFKC does not fold still import, for example `## Sɛcret` (U+025B Latin open e). A list can never be complete. Add a few (`ɛ`, `ԑ`) or accept.
5. **note (qzq literal, question 2).** Literal "qzq" in prose (any case, because `lettersOnly` lower-cases first) only ever adds matches: "secret" has no q or z, so the substitution can never break a real match. The only effect is over-skip of strings like `sqzqcret`, which do not occur. No leak and no meaningful over-skip.
6. **note (tests).** `src/lib/engine/import-reference-images.test.ts:187-207` has the 8 layouts with exact `{ refs: [], skipped: true }` and two keep cases. When 1-3 land, add the 8 probe6 leak layouts and 2 or 3 of the finding-3 prose lines as must-import cases.

Accepted and not counted: `displayNone`, `footnoteAbove`, and the `[[`/`](` cost.

## Answers to the questions

1. **Review-5 findings 1-3 in the real file:** yes. Finding 1 is at `:154`, finding 2 at `:79` and `:92`, finding 3 at `:66-73` and `:84-87`. probe5 run against the real file: all 8 skip. Finding 2 as specified is too narrow (finding 1 above). That gap comes from my review-5 regex, not from the Builder's transcription.
2. **qzq and the two-wildcard rule:** qzq gives no leak and only negligible over-skip (note 5). The two-wildcard rule leaks only when the pair starts the word (finding 2). The bigger side effect is the wildcard on punctuation entities (finding 3).
3. **Fresh layouts:** 8 leaks (finding 1), 1 leak (finding 2), 7+ over-skip phrases (finding 3), and 1 older look-alike gap (finding 4). These are safe: `</b >`, `<br/>`, upper-case tags, multi-line attributes, a split word across the cut paragraph, `%%` splits across blank lines, and `&lt;b&gt;` (it skips; fails closed).
4. **Exports used by `vault-universe.ts`** (`cutLine`, `frontMatterInfo`, `vault-universe.ts:18`): signatures unchanged, `.d.mts` matches, and the `vault-universe` tests pass. Behaviour changes only in the fail-closed direction: a split word above the first match now makes the whole body private, and finding 3's over-skip carries over too.

## Checks (run by me)

PowerShell, `apps/web`:
```
npx vitest run src/lib/engine/import-reference-images.test.ts src/lib/import/vault-universe.test.ts
 Test Files  2 passed (2)
      Tests  136 passed | 1 skipped (137)
vitest exit=0
npx tsc --noEmit -> tsc exit=0
```

Probes against the real file: `r5rev2/probe5.mjs` gave 8/8 skip, with `plainCompare`/`apostrophes` kept. `real/f5_probe4` gave 13/13 (`displayNone` accepted), false skips 7/16. `real/f5_probe3` leaked only `footnoteAbove`. `real/f5_probe2` was all safe. `real/f5_overskip4` gave `{ files: 436, lines: 22390, oldHit: 150, newOnly: 0 }`.

New in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\r6rev\`:
- `probe6.mjs`: findings 1, 2 and 4 plus safe controls.
- `overskip6.mjs`: finding-3 phrases.
- `entcorpus.mjs`: the corpus has no entities.
- `perf6.mjs`: pathological timings.
- `makefix6.cjs`: builds `fix6.mjs` from the real file with the fixes for 1-3.
- `f6_*.mjs`: every probe re-run against `fix6.mjs`. Results: probe6 has only `openE` left (finding 4); overskip6 keeps all prose; probe5, probe4, probe3 and probe2 are unchanged; overskip4 gives `newOnly: 0`; perf5 `<` cases stay at 53 ms or less.

## Not done

No build, database, git, model or agy calls. Only made-up strings and project docs/openspec/gm-rules markdown were fed to the script. No `HunterXHunterLarp/`, `.env*` or Secret section opened. I did not run full `npm test` (another builder is editing `src/app/stories`).
