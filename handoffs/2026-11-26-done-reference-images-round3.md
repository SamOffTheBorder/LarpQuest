# Done: reference images importer, round 3 (2026-11-26)

Builder: Claude Sonnet subagent. Brief: `handoffs/2026-11-26-builder-reference-images-round3.md`. Needs review by a different agent.

## Changes (apps/web)

1. Encoded Secret: `scripts/import-reference-images.mjs`, `lenientDecode` (above `ATX_LINE`) and `cutLine`. Each whole line is tested raw, then after lenient percent-decoding (up to 3 passes; runs of valid `%XX` bytes decoded; a run that fails to decode keeps its non-ASCII bytes as they are while its ASCII bytes still decode; a stray `%` is left alone), before any `#`/`?` split or image filter. The cut is the first line where either matches; move-up, heading and front-matter rules unchanged. This REPLACES the per-line `parseImageRefs` pass in `cutLine` (`parseImageRefs` is still used once per line by `analyzeNote`).
2. "(matched by name)": `resolveInImages` sets `byName = found.matched === 1 && found.wanted > 1`.
3. `escapeControl`: also escapes U+0080-U+009F (incl. U+0085), U+200E/F, U+2028/9, U+202A-U+202E, U+2066-U+2069 as `\uXXXX`; C0/DEL keep their existing `\t \n \r \xNN` forms. Stored paths unchanged.
4. Tests (`src/lib/engine/import-reference-images.test.ts`, new describe "round 3"): fragment (`%23`, `#%73ecret`), query (`%3F`), remote and non-image targets, wiki fragment, failed decodes, double and triple encoding, move-up through a paragraph, heading lines, front matter, control chars in a `rel` label, a timing guard. The byName test was updated (`Pics/Lena/face.png` and `Images/files/Lena/face.png` no longer flagged; `Elsewhere/Deeper/face.png` flagged).

Note on `%` handling: `Folder/%.png` alone is still imported as a target (no Secret); only a Secret match cuts.

## Timing (5,000 lines, 2 image refs each, best of 5)

`cutLine` 46.2 ms, `analyzeNote` 52.0 ms (review figure for the old code: 46 and 53 ms; the second parse pass is gone from `cutLine`).

## Checks (PowerShell, apps/web)

- `npx vitest run src/lib/engine/import-reference-images.test.ts`: 1 file passed, 143 passed, 2 skipped (145), VITEST_EXIT=0.
- `npm run typecheck`: `tsc --noEmit`, TSC_EXIT=0.
- Bytes (CR/LF): `.mjs` 27324, CR=470 LF=470 (CRLF, 0 bare LF); `.d.mts` 1753, CR=0 LF=20 (unchanged, no edit needed); test 28990, CR=0 LF=525.

## Skipped / notes

- `.d.mts` not changed (no signature change; `cutLine` already declared).
- The Edit tool rewrote `\u` escapes as raw characters and stripped CRLF once; I repaired the regex line and restored CRLF via a script. Reviewer: confirm the `escapeControl` regex source holds literal `\u` escapes.
- No importer run, no git, build, DB, network or agy calls.
