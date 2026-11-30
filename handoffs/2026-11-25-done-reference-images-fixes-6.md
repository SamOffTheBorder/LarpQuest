# Done: reference images round 6 fixes (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-fixes-6.md`.

## What was done

In `apps/web/scripts/import-reference-images.mjs` (CRLF preserved):
1. Finding 1: `cutLine` now runs `bodyMentionsSecret(lines.slice(0, cut))` after a per-line cut is found and returns `frontMatterEndLine(lines)` when it hits.
2. Finding 2: `stripMarkup` tag regex is now `/<\/?[A-Za-z][A-Za-z0-9-]*(?:[^<>"']|"[^"<]*"|'[^'<]*')*>/g`; the one in `mentionsSecret` is `/<\/?[a-z][^<>]*>/g`.
3. Finding 3: `skeletonEntities` returns the wildcard marker `qzq` for an unknown entity; `lettersOnly` turns it into a space; a new `skeletonHit` tests the skeleton with the dropped-entity check (`SECRET` after removing spaces) and `SKEL` (`/(?=[s ][e ][c ][r ][e ][t ])(?! {2})/`, no two wildcards in a row). Used in `mentionsSecret` and `bodyMentionsSecret`. A literal "qzq" in text is also treated as a wildcard, which only fails closed.
4. Tests: new `describe('Secret layouts never leak (round 5 review)')` in `src/lib/engine/import-reference-images.test.ts` with the 8 layouts (splitThenLaterHeading, pctSplitThenLaterHeading, ltBeforeTagSameLine, ltBeforeTagSpansLines, ltDashBeforeTag, varepsilon, straightepsilon, dscy), each asserting `{ refs: [], skipped: true }`, plus an over-skip test (`HP < 5 and > 3`, a run of unknown entities `&a;...&f;`) that still imports.

Exports and signatures unchanged. `.d.mts` needed no change (no new exports).

## Files changed

- `apps/web/scripts/import-reference-images.mjs`
- `apps/web/src/lib/engine/import-reference-images.test.ts`

## Checks (real output)

Probes against the real file (`r5rev2/probe5.mjs`, `perf5.mjs` import it directly; `f5_*.mjs` were copied to `r5rev2/real/` with the import swapped from `fix5.mjs` to the real file):
- probe5: all 8 leaks `ok` (skipped true); all nested/CRLF/ref-link cases `ok`; `plainCompare` and `apostrophes` kept; `manyLt` and `useCrete` skip (fail closed, as in the review).
- f5_probe4 (real): 13/13 ok, only `displayNone` LEAK (accepted); over-skip phrases 7/16 unchanged.
- f5_probe3 (real): only `footnoteAbove` LEAK (accepted). f5_probe2 (real): 30/30 safe. f5_overskip4 (real): `{ files: 436, lines: 22390, oldHit: 150, newOnly: 0 }`.
- Corpus (`corpus6.mjs`, real now vs the same file with only the new `cutLine` line removed): `{ files: 436, same: 436, diff: 0, cutEarlierInFix: 0 }`. `corpus5.mjs` (real vs the reviewer's sketch) gave the same 436/0.
- perf5: `mentionsSecret` lt x 50k 4 ms, `bodyMentionsSecret` 1 ms, `analyzeNote` 3 ms; realistic 327 KB note with `<` and no `>` 54 ms; normal 8000 lines 59 ms. All `<` cases under 60 ms. `[[` x 50k (7-11 s) and `](` x 50k (2.9 s) stay slow: accepted, out of scope.

PowerShell, `apps/web`:
```
npx vitest run src/lib/engine/import-reference-images.test.ts src/lib/import/vault-universe.test.ts
 Test Files  2 passed (2)
      Tests  129 passed | 1 skipped (130)
vitest exit=0
npm run typecheck  -> tsc --noEmit, tc exit=0
```

## Skipped / notes

- The "old" side of the corpus comparison reverts only the `cutLine` change; the regex and entity changes were checked by the reviewer against the sketch (0 changed cuts) and now by the real file matching the sketch (corpus5 same 436/436).
- No build, database, git, model or agy calls. No `HunterXHunterLarp/`, `.env*` or Secret section opened; only made-up strings and docs/openspec markdown were fed to the script.
- The `display:none` leak and `[[`/`](` performance left as decided.
