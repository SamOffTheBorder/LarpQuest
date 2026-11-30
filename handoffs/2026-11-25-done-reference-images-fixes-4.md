# Done: reference-image fixes, round 4 (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-fixes-4.md`.

## What was done

1. Finding 1: `LINE_BREAK = /\r\n|\r|\n/`.
2. Finding 2: `mentionsSecret` now also tests a letters-only skeleton (drops unknown named entities, `%%...%%`, HTML comments, quote-aware tags, link targets, wiki aliases; then `normalizeForSecret`, strips non-letters, looks for "secret").
3. Small capitals added to `LOOKALIKES`.
4. Added a `describe` with all 15 probe3 layouts (made-up strings), each expecting `{ refs: [], skipped: true }`, plus a test that "She uses credit" and "Ferry notes" are not skipped.

Extra (needed for layout `cyrNamed`, `S&iecy;cret`): added Cyrillic named entities (`iecy scy tcy gcy acy ocy`) to `NAMED_ENTITIES`, so they decode to look-alike letters that the map folds to Latin. Other Cyrillic named entities are still not covered (owner decision 3 in the review).

## Files changed

- `apps/web/scripts/import-reference-images.mjs`
- `apps/web/src/lib/engine/import-reference-images.test.ts`
- `.d.mts` unchanged (no signature change).

## Checks (apps/web)

`npm run typecheck`: `tsc --noEmit`, no errors.

`npm test` tail:
```
 Test Files  240 passed (240)
      Tests  3198 passed | 2 skipped (3200)
```

Probe2 layouts are covered by the existing "round 1 and round 2" tests, which pass.

## Notes

- A first run from the Bash tool failed every suite with "Cannot read properties of undefined (reading 'config')" (environment issue); PowerShell runs are clean.
- Not done: no git, build, database, `.env*` reads, or real-folder runs.
