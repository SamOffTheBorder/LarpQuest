# Builder handoff: reference-image fixes, round 4 (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-reference-images-fixes-4.md

## Read first

- Review: `handoffs/2026-11-25-done-reference-images-fixes-3-review.md` (findings 1 and 2; 3 and 4 are owner decisions, do not act on them except adding small capitals to the look-alike map, which is free)
- Probes in `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad\`: `probe3.mjs` (the 15 leaks), `fixidea.mjs` (the reviewer's proposed letters-only test)
- `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`), `apps/web/src/lib/engine/import-reference-images.test.ts`

## Scope

1. Finding 1: `LINE_BREAK = /\r\n|\r|\n/` only.
2. Finding 2: add the letters-only secret test (drop unknown entities, `%%…%%`, HTML comments, tags with quoted `>`, link targets and wiki aliases, then strip non-letters and look for "secret"), as in `fixidea.mjs`.
3. Add small capitals to the look-alike map.
4. Add each of the 15 `probe3.mjs` layouts as a test (made-up strings only); all must report the image skipped.

Edit only the script, its `.d.mts`, and the test file. No git, build, database or supabase commands, never run the script against a real folder or database, no `.env*` reads, never open campaign folders.

## Acceptance

All 15 probe3 layouts and all probe2 layouts are safe; `npm run typecheck` and `npm test` from `apps/web` pass; paste real tails in the done note.
