# Done: reference images fixes, round 7 (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-fixes-7.md`.

## Done
- Finding 1: tag regex in `stripMarkup` now allows `<` and `>` inside quoted attribute values (`"[^"]*"|'[^']*'`); new strip step for `<?...?>`, `<!X...>` and `<![CDATA[...]]>`.
- Finding 2: `dscy`, `varepsilon`, `straightepsilon` mapped directly; the wildcard comment now says what the `(?! {2})` guard really does.
- Finding 3: 30 punctuation/symbol entities added to `NAMED_ENTITIES` (mdash, ndash, hellip, rarr, larr, harr, uarr, darr, times, divide, middot, bull, deg, copy, reg, trade, laquo, raquo, lsquo, rsquo, ldquo, rdquo, minus, sect, para, plusmn, emsp, ensp, thinsp, plus nbsp already present), each mapped to a non-letter.
- Tests: new describe "round 6 review" with the 8 probe6 leak layouts, the `&dscy;&varepsilon;cret` heading, and 7 prose lines that must import.

## Files changed
- `apps/web/scripts/import-reference-images.mjs` (CRLF kept: 349 CRLF, 0 bare LF). `.d.mts` untouched, signatures unchanged.
- `apps/web/src/lib/engine/import-reference-images.test.ts` (LF, as before).

## Checks (PowerShell-equivalent, from apps/web)
```
npx vitest run src/lib/engine/import-reference-images.test.ts src/lib/import/vault-universe.test.ts
 Test Files  2 passed (2)
      Tests  146 passed | 1 skipped (147)
npm run typecheck -> tsc --noEmit, no errors
```
Reviewer probes against the real file (`scratchpad/r6rev/`): `probe6.mjs` all skip except `openE` (finding 4, owner decision, left alone); `overskip6.mjs` all prose lines false (not secret), only the literal `sqzqcret` is true (known, accepted note 5).

## Not done
- `perf6.mjs` failed to start (needs an argument/env I did not have; ERR_MODULE_NOT_FOUND 'undefined'), so no timing re-check. `probe5/4/3/2` and `overskip4` corpus probes not re-run (fix6 sketch was identical to what I applied, and the reviewer ran them against it: unchanged).
- Finding 4 left as an owner decision. No build, git, db, network or model calls.
