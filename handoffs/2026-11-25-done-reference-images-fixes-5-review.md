# Review: reference-image fixes, round 5 (2026-11-25)

Reviewer: Claude Opus. Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-reviewer-reference-images-fixes-5.md`.

## Verdict: REQUEST CHANGES (small, contained)

Review-4 findings 1, 2, 3 and 6 are fixed as specified. All 13 probe4 layouts skip, probe3 and probe2 are unchanged (only the known owner-decision cases `displayNone` and `footnoteAbove` import), there are 0 new over-skips on 436 doc/openspec files, and the tests are real. But I found 8 new made-up layouts that still import an image sitting after a rendered "Secret". They fall into three groups. A sketched fix of about 10 changed lines closes all 8, changes no cut on the 436-file corpus, and also removes most of the long-line cost (`r5rev2/fix5.mjs`).

## Findings (ranked)

1. **fix-now (privacy).** `apps/web/scripts/import-reference-images.mjs:147-152` (`cutLine`). The whole-body check runs only when **no** line matches. If a split word sits above the image and a plain "Secret" line comes later, the per-line rule cuts at the later line and the image above it is imported:
   - `Se<span\n>cret\n\n![[hidden.png]]\n\n## Secret\nx`
   - `Se%%\nx\n%%cret\n\n![[hidden.png]]\n\n## Secret`
   The review-4 sketch had the same gap, so this is my miss as much as the Builder's. Fix (probed): after the per-line cut is found, also run `bodyMentionsSecret(lines.slice(0, cut))`. If it finds "secret", return `frontMatterEndLine(lines)`.
2. **fix-now (privacy).** `:79` (skeleton tag strip) and `:89` (`normal.replace(/<[^>]*>/g, '')`). Both tag regexes start at **any** `<`, including a literal one in prose, and run to the next `>`. That strips the real letters in between:
   - `## HP < 5 Se<b>cret` (one line): both regexes remove `< 5 Se<b>`, leaving "HP cret".
   - `## a<-b Se<b>cret`.
   - `HP < 5. Se<span\n>cret` (body mode: the strip also crosses lines).
   CommonMark renders each one as "... Secret". This gap was there before round 5 (round 5 did not touch either regex), but it is a leak under the same standard. Fix (probed): match only a real tag start, and allow no `<` inside the tag, as CommonMark requires:
   `/<\/?[A-Za-z][A-Za-z0-9-]*(?:[^<>"']|"[^"<]*"|'[^'<]*')*>/g` in `stripMarkup`, and `/<\/?[a-z][^<>]*>/g` at `:89` (the text is already lower-cased there).
3. **fix-now (privacy).** `:63-73` (`skeletonEntities`). The letter map is still an allow-list, so a letter entity that is not on it gets dropped and deletes its letter:
   - `## S&varepsilon;cret`, `## S&straightepsilon;cret` (ϵ, same as `&epsiv;`, which is mapped).
   - `## &dscy;ecret` (Cyrillic ѕ, which `LOOKALIKES` already maps when written directly).
   Adding names one at a time will keep missing some. Fix (probed, fails closed): replace an unknown entity with a wildcard instead of nothing, and also test the skeleton with `/[s\0][e\0][c\0][r\0][e\0][t\0]/` (no two wildcards in a row, so `&a;&b;&c;...` alone cannot match). In my sketch the dropped-entity test still runs too. If the owner prefers a list, at least add `varepsilon`, `straightepsilon` and `dscy`.
4. **owner-decision (performance, low).** Answer to question 3. The cost is acceptable for real notes, but the body check made the tag regex quadratic in **note** size, not just line size. Measured with `analyzeNote`: a note of N lines like `HP < 5 means the boss enrages.` with no `>` takes 44 ms at 39 KB, 640 ms at 162 KB and 2.4 s at 327 KB. Pathological single lines: 50 KB of `<` takes 10.2 s in probe4 (5.3 s in a separate run), 100 KB of `[[` 9.4 s, 100 KB of `](` 4.3 s, 200 KB of `<!--` 4.3 s. The finding-2 regex brings all the `<` cases down to under 60 ms (327 KB note: 55 ms; `<` x 50k: 4 ms). `[[` (8.0 s) and `](` (2.9 s) stay quadratic. They could be bounded by excluding `[` and `(` from the scanned spans, but that strips less, so it needs its own leak probe. Recommendation: land the finding-2 regex and accept the rest. These are the owner's own files, and nothing hangs or crashes.
5. **note (tests).** `src/lib/engine/import-reference-images.test.ts:160-185`. The 13 probe4 layouts and the `use\nCrete` fail-closed test are present and assert `{ refs: [], skipped: true }` exactly. When findings 1-3 land, add the 8 probe5 layouts above in the same way.

Accepted and not counted: `displayNone` (review-4 finding 4) and `footnoteAbove` (round-3 owner decision 4).

## Answers to the questions

1. **Review-4 findings 1-3 and 6:** fixed. Finding 1 is in `cutLine`, so `vault-universe.ts` gets it too, and its tests pass. Finding 2 is at `:80`. Finding 3 is at `:63-73`. Finding 6 is at test `:160-185`. One limit: finding 1 is only fixed for notes with no single-line match (my finding 1 above).
2. **New leaks / over-skips:** 8 leaks (findings 1-3). Nested markup (`<b><i>`, nested comments, `%%<b>%%`, quoted `>` in attributes, and tags nested across five lines) is safe. Windows line endings (`\r\n` and lone `\r` with spanning tags, comments and `%%`) are safe. Reference links, inline links and wiki aliases split across lines are safe. Over-skip: 0 new over 22,390 lines (`overskip4`), and 0 changed cuts over 436 whole files (`r5rev2/corpus5.mjs`, shipped against the sketch). Words that only join across a line break (`use\nCrete`, `sec\nret`) now skip the note, which fails closed and does not occur in the corpus.
3. **Long-line cost:** see finding 4. It is acceptable for real notes (under 50 ms at typical note sizes), and the finding-2 regex removes the worst cases.

## Checks (run by me)

PowerShell, `apps/web`, `npx vitest run import-reference-images vault-universe`:
```
 Test Files  2 passed (2)
      Tests  110 passed | 1 skipped (111)
   Duration  306ms
exit=0
```
`npx tsc --noEmit`: `tsc exit=0`. The `turns.ts` error from the done note no longer reproduces. I did not run the full `npm test`.

Probes in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`:
- `probe4.mjs`: 13/13 ok, `displayNone` LEAK (accepted), over-skip phrases 7/16 (unchanged).
- `probe3.mjs`: all ok except `footnoteAbove` (accepted). ReDoS 291 / 2691 ms.
- `probe2.mjs`: 30/30 safe.
- `overskip4.mjs`: `{ files: 436, lines: 22390, oldHit: 150, newOnly: 0 }`.
- `fixidea4.mjs`: 13/13 ok, `newFalseSkips: 0`.
- New, in `r5rev2/`: `probe5.mjs` (the 8 leaks plus the nested/CRLF/control cases), `perf5.mjs` (timings), `fix5.mjs` (fix sketch for findings 1-3), and `f5_*.mjs` (all probes re-run against the sketch: probe5 0 leaks, probe4/3/2 unchanged, overskip `newOnly: 0`). Also `corpus5.mjs` (436 files: same cut 436/436, about 350 ms total for both).

## Not done

No git, build, database, supabase or model calls. Only made-up strings and project docs/openspec markdown were fed to the script. No `.env*`, no campaign folders, no Secret sections read.
