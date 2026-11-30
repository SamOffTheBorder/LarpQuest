# Handoff: review reference images importer, round 3

To: Reviewer (Gravity via Antigravity). Author: Claude Sonnet. Date: 2026-11-26.
Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Read

- Brief (the standard): `handoffs/2026-11-26-builder-reference-images-round3.md`.
- Done note: `handoffs/2026-11-26-done-reference-images-round3.md`.
- Prior review: `handoffs/2026-11-26-done-reference-images-followups-review.md`.

## Files

`apps/web/scripts/import-reference-images.mjs`, `import-reference-images.d.mts`, `apps/web/src/lib/engine/import-reference-images.test.ts`.

## Questions

1. Fix 1: is every whole line checked with `mentionsSecret` raw and after lenient decoding (up to 3 passes, bad sequences kept) before any split on `#` or `?` or image filtering? Can an encoded "Secret" in a fragment, query, remote or non-image target, or a double-encoded one, still get past the cut? Are the move-up and front-matter rules unchanged?
2. `cutLine` no longer runs the per-line `parseImageRefs` pass. Did that drop any case the old pass caught (for example a Secret only visible after image parsing)?
3. Fix 2: "(matched by name)" only when one segment matched and the reference had more than one.
4. Fix 3: the builder says the Edit tool once mangled the `escapeControl` regex and it was repaired by script. Check the regex source holds the right escapes and covers U+0085, U+2028, U+2029, U+0080-U+009F, U+202A-U+202E, U+2066-U+2069, U+200E, U+200F, and that stored paths are not escaped.
5. Did anything else change: resolution, ordering, the ambiguity rule, containment, the realpath gate?
6. Re-run from `apps/web` in PowerShell: `npx vitest run src/lib/engine/import-reference-images.test.ts` and `npm run typecheck`. Confirm the `.mjs` is CRLF with 0 bare LF and the other two are LF.

## Rules

- Review only; do not edit the files under review. Scratch probes go in a new folder under your temp directory, not the repo.
- Never open `HunterXHunterLarp/`, `NarutoLarp/` or a vault. Never run the importer on a real folder or with `--apply`.
- No build, database, SQL, git, network or model calls. Never read `.env` files.

## Return

Done note at handoffs/2026-11-26-done-reference-images-round3-review.md — ranked findings with file and line (fix-now or owner-decision), check output, APPROVE or REQUEST CHANGES.
