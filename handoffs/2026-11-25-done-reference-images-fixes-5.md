# Done: reference-image fixes, round 5 (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-fixes-5.md`.

## What was done

1. Finding 1: new exported `bodyMentionsSecret(lines)`. It takes the body after front matter, strips `%%...%%`, comments and tags across lines (`[\s\S]*?`), drops newlines (letters-only test) and looks for "secret". `cutLine` calls it when no single line matches and returns the body start index, so nothing in the body is imported. It lives in `cutLine`, so the universe-mode caller (`src/lib/import/vault-universe.ts`, which imports `cutLine`) gets the same protection (no edit to that file).
2. Finding 2: `\]\[[^\]]*\]` is stripped in the letters-only skeleton (per line and whole body).
3. Finding 3: `skeletonEntities` maps `<letter>(acute|grave|circ|uml|tilde|cedil|ring|caron|macr|breve|ogon|dot|strok)`, `<letter>(fr|opf|scr)` and a small Greek map (epsilon epsiv epsi tau rho omicron alpha iota sigma sigmaf sigmav) to the base letter, keeps known entities, drops the rest.
4. Finding 6: the 13 probe4 layouts added as `Secret layouts never leak (round 4 review)`, each `{ refs: [], skipped: true }`. Plus one test showing the fallback fails closed: `use\nCrete` skips the note (it does not accept it, unlike the review's guess).

## Files changed

- `apps/web/scripts/import-reference-images.mjs`
- `apps/web/scripts/import-reference-images.d.mts` (added `bodyMentionsSecret`)
- `apps/web/src/lib/engine/import-reference-images.test.ts`

## Checks (PowerShell, apps/web)

`npx vitest run import-reference-images vault-universe`:
```
 Test Files  2 passed (2)
      Tests  110 passed | 1 skipped (111)
```
Probes: probe4 all 13 targeted `ok`; the only `LEAK` is `displayNone` (review finding 4, owner decision, not acted on). probe3: only `footnoteAbove` (known owner decision). probe2: no LEAK lines. overskip4: `{ files: 436, lines: 22390, oldHit: 150, newOnly: 0 }`.

`npm run typecheck`: FAILS, not from my files:
```
src/lib/engine/turns.ts(1020,8): error TS2304: Cannot find name 'localWorkersEnabled'.
```
`npm test`: FAILS in `src/lib/engine/turns.test.ts` (first run 73 failures, second run 1: `scheduleExtractionKick > serialises concurrent kicks`). That file belongs to the other Builder editing extraction files (in flux). All other 240 test files pass, including both mine. Not re-run clean; the owner/Manager should re-run after the extraction Builder finishes.

## Skipped / open

- Typecheck and full `npm test` not green because of the extraction Builder's in-progress `turns.ts`.
- Finding 4 (`displayNone`) and finding 5 (quadratic regexes on pathological lines) untouched.
- No git, build, database, `.env*` or campaign-folder access; the script was only imported against inline made-up strings.
