# Done: reference images round 8

## What changed
- `apps/web/scripts/import-reference-images.mjs` (stripMarkup): merged the tag, PI, CDATA and declaration passes into one regex (the review's), so the leftmost construct wins.
- `apps/web/src/lib/engine/import-reference-images.test.ts`: two must-skip cases added to the layouts table: `## Se<!X a<b>cret` and `## Se<b title="<!x">cret`.

## Checks (from apps/web)
- `npx vitest run src/lib/engine/import-reference-images.test.ts`: 1 file passed, 119 passed, 1 skipped (120).
- `npm run typecheck`: `tsc --noEmit` clean, no output.

## Notes
- The importer file has LF line endings on disk (zero CR bytes before and after), not CRLF; the edit kept them unchanged.
- Skipped: findings 2 and 3 (out of scope). No build, git, network or model calls.
