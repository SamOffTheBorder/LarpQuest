# Reviewer handoff: character refs fixes, re-review (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-image-character-refs-fixes-review.md

## Read first

- Your first review: `handoffs/2026-11-25-done-image-character-refs-review.md`
- The fix brief: `handoffs/2026-11-25-builder-image-character-refs-fixes.md`
- The Builder's done note: `handoffs/2026-11-25-done-image-character-refs-fixes.md`
- Changed files (under `apps/web/src/lib/engine/`): `character-refs.ts`, `character-refs-loader.ts`, `character-refs.test.ts`, `chapter-illustration-refs.test.ts` (new)

## Questions to answer

1. Does each of the 6 items fix its finding? Check the code, not the note.
2. Overlap masking: can blanking a longer match create or destroy a whole-word boundary for a shorter name (for example punctuation next to the masked span)? Are names that differ only by case handled?
3. Storage path: is the prefix check safe against `..`, a doubled slash or a story id that is a prefix of another id?
4. Sniffing: are the png, jpeg and webp signatures correct, and is a mismatched image skipped, not sent?
5. Do the new tests fail without their fixes? Name any that would still pass.
6. Privacy is unchanged: characters still come only from `chapters.entity_ids` matched against the GM-stripped prompt.

## Rules

- Read-only review: write only your done note.
- No build, database or supabase commands, no real model calls, no `.env*` reads. Never open campaign folders.
- Other Builders may be editing settings pages and `src/lib/world-map/` at the same time. If a test fails there, say so and judge this change on its own diff.
- Run `npm run typecheck` and `npm test` from `apps/web` and paste the real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), then ranked findings with file and line, each marked fix-now or owner-decision.
