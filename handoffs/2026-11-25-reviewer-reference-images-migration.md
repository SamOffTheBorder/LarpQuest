# Reviewer handoff: reference image data, import script, upload hardening (2026-11-25)

To: Reviewer (Claude Opus). The Builder was Claude Sonnet.
Done note at handoffs/2026-11-25-done-reference-images-migration-review.md

## Read first

- Brief: `handoffs/2026-11-25-builder-reference-images-migration.md`; Builder's done note: `handoffs/2026-11-25-done-reference-images-migration.md`
- Changed: `supabase/migrations/20261125000001_reference_image_aliases_batches.sql`, `src/lib/supabase/database.types.ts` (hand-edited), `character-refs-loader.ts`, `character-refs.ts`, `entity-images.ts`, `image-actions.ts`, `reference-images.tsx`, `scripts/import-reference-images.mjs` (+`.d.mts`), and their tests

## Questions

1. Migration: correct, idempotent enough for `supabase migration up --local`, RLS still gated through `story_members` (project rule 5), partial unique index right, no data change? Do the hand-edited types match what generation would produce?
2. Loader: primary else oldest, the timestamp sort fixed with id tie-break, alias matching cannot match a substring wrongly (short alias inside a longer word) or let one story's character match another's.
3. Upload: UUID plus story-membership check, byte sniffing for png/jpeg/webp, size cap, all before any storage write; no path built from user input.
4. Import script, most important for privacy: it must ignore everything under any heading containing "Secret" (and to the end of that section, including nested headings), never print note text, resolve images only inside the given folder (`..`, absolute paths, symlinks, URL-encoded paths), dry run by default, refuse remote URLs without the flag, never log the service key. Could it upload an image embedded only in a Secret section?
5. Rules 3 (entity_history) and 8: does any of this change entity state in a way that needs a history row?
6. Do the new tests fail without their code?

## Rules

Read-only review: write only your done note. No git, build, database or supabase commands, don't apply the migration, don't run the script against anything but test fixtures, no `.env*` reads, no real model calls, never open campaign folders. Another Builder is editing `image-prompts*`, `chapter-illustration*`, `turns*`, `chapter-images.tsx` and story settings; if a test fails there, say so. Run `npm run typecheck` and `npm test` from `apps/web`; paste real tails.

## Return

Verdict (APPROVE or REQUEST CHANGES), ranked findings with file and line, each fix-now or owner-decision.
