# Reviewer handoff: reference-image fixes, round 2 (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-reference-images-fixes-2-review.md

## Read first

- Previous review: `handoffs/2026-11-25-done-reference-images-fixes-review.md` (the probe list)
- Brief: `handoffs/2026-11-25-builder-reference-images-fixes-2.md`; Builder's done note: `handoffs/2026-11-25-done-reference-images-fixes-2.md`
- Changed: `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`), `apps/web/src/lib/engine/import-reference-images.test.ts`, `entities/[entityId]/page.tsx`, `image-actions.ts`, the reference loader, and wherever `isCharacterType` lives (+test)

## Questions

1. Most important, privacy: probe again with fresh made-up layouts, not only the listed ones. Can any image that appears only inside a Secret section still be selected? Try mixing (a fence opened inside Secret and closed after a real heading, nested callouts, a Secret heading inside a fence outside any section, CRLF, BOM, tabs, unclosed `%%`, a Secret heading followed directly by an image on the next line, two Secret sections). Is the second net reached on every path, and does skipping print only the note's file name?
2. Is over-skipping acceptable (a callout then any later image skips the whole note)? Your recommendation for the owner.
3. `isCharacterType`: used consistently in the page card, upload action and loader? Moving the type check from SQL `.eq` into code: any query that now loads far more rows, or any RLS or story-scope check lost?
4. The Reference images card now characters only.
5. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, never run the script against anything but made-up fixtures, no `.env*` reads, never open campaign folders, no real model calls. Other Builders are editing dice files and `media-gateway.ts`/`chapter-illustration.ts`; failures there are not this change; say so. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
