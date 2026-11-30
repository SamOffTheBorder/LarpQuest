# Reviewer handoff: reference-image fixes, round 3 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-reference-images-fixes-3-review.md

## Read first

- Round 2 review: `handoffs/2026-11-25-done-reference-images-fixes-2-review.md` and its probe `probe2.mjs` (search the scratchpad `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\` for it)
- Brief: `handoffs/2026-11-25-builder-reference-images-fixes-3.md`; Builder's done note: `handoffs/2026-11-25-done-reference-images-fixes-3.md`
- Changed: `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`), `apps/web/src/lib/engine/import-reference-images.test.ts`, `entity-images.test.ts`, `character-refs.test.ts`

## Questions

1. Can any image whose reference is on or after the first normalised "secret" line still be imported? Try hard: new spellings, entity tricks, HTML comments spanning the line, reference-style image links whose definition sits above the cut but whose use sits below (and the reverse), images inside front matter, CRLF, BOM, very long lines, the Builder's paragraph-backtrack rule (could it ever move the cut *later*?).
2. Finding 6/8: the script matches `Character` rows through the trim/lowercase rule and keeps the story filter; the mock honours the type filter; the loader test is real.
3. Do the tests fail on the old code (Builder says 33 of 61)? Spot-check a few by reading.
4. Is the skip line limited to the note's file name (no GM text printed)?
5. The Builder saw one flaky failure in `chapter-illustration.test.ts` near line 656 (`imageInsertErrors`, edited at the same time by another Builder). Run that file 3 times; say whether it is flaky.

## Rules

Read-only review: write only your done note (scratchpad probe scripts allowed, made-up fixtures only). No git, build, database or supabase commands, never run the import script against a real folder or database, no `.env*` reads, never open campaign folders. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
