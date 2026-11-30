# Done: reference image data, import script and upload hardening (2026-11-25)

Builder: Claude Sonnet. Brief: `handoffs/2026-11-25-builder-reference-images-migration.md`. Needs review by Claude Opus.

## Done

1. Migration `supabase/migrations/20261125000001_reference_image_aliases_batches.sql`: `entities.aliases text[] not null default '{}'`; `chapter_images.batch_id uuid` (nullable, partial index); `entity_reference_images.is_primary boolean not null default false` plus a partial unique index (one primary per entity). Schema only. RLS unchanged: all three tables already gate through `story_members`, and column additions need no new policy.
2. `src/lib/supabase/database.types.ts`: the three columns added by hand (typecheck needs them; I did not run supabase to regenerate). Regenerating later should give the same result.
3. Loader (`character-refs-loader.ts`, `character-refs.ts`): primary image first, else oldest; `localeCompare` replaced by `compareCreatedAt` (Date.parse, id tie-break, unparseable last); entities select `aliases`; `pickDepictedCharacters` matches name or any alias (longest-first masking kept).
4. Upload hardening (`entity-images.ts`, `entities/[entityId]/image-actions.ts`): `storyId` and `entityId` must be UUIDs, entity must be a character in that story, bytes must sniff as png/jpeg/webp and be 1 byte to 2 MB; content type and extension come from the bytes (jpeg stored as `.jpg`). `uploadEntityImage` now takes `{ bytes }` only. Checks run before any storage write.
5. Script `apps/web/scripts/import-reference-images.mjs` (+ `.d.mts`): `node scripts/import-reference-images.mjs <story-id> <folder> [--apply] [--allow-remote]`. Dry run by default. Reads `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` from the environment (the Manager must provide them; the script reads no files for env). Refuses a non-local URL without `--allow-remote`. Parses `![[x.png|w]]` and `![](path)`, drops everything under a heading containing "Secret" (that level and below), resolves only inside the folder (symlinks resolved, absolute and `..` refused), matches note file name to character name or alias (oldest wins ties), dedupes by SHA-256 against the character's existing stored images, uploads to `<story>/<entity>/<uuid>.<ext>`, inserts the row, marks primary the first new image when the character has none. Prints only file names and character names.
6. Tests: `character-refs.test.ts` (primary pick, sub-second ordering, alias match, upload helpers, uuid, ordering), `entity-images.test.ts` (non-UUID id, non-character entity, bad bytes, empty, type and extension from bytes, over 2 MB), new `src/lib/engine/import-reference-images.test.ts` (parsing, Secret stripping, path escape, symlink, matching, args). Fixtures are temp folders only.

## Checks (apps/web)

`npm run typecheck`:
```
> web@0.1.0 typecheck
> tsc --noEmit
```
(exit clean, no errors)

`npm test`:
```
 Test Files  234 passed (234)
      Tests  3050 passed | 1 skipped (3051)
   Duration  14.33s
```

## Applying the migration locally (Manager)

Not applied by me. Apply without a reset, for example `npx supabase migration up --local` (or `supabase db push --local`), then run the RLS coverage query from CLAUDE.md. Apply it before running the app: the loader selects `entities.aliases` and `is_primary`, and without the columns it quietly returns no references.

## Notes and open questions

- The 2 MB cap now also applies to uploads (it already applied at render time). The script reports and skips larger images; the Manager will see these in the dry run.
- `entities.aliases` is not yet filled by the importer or editable in the UI; the script and loader read it, so aliases must be set separately (out of scope here).
- `chapter_images.batch_id` is added only; nothing writes it (belongs to the other Builder's work).
- The script is ESM `.mjs` using `createRequire` for `@supabase/supabase-js`, so it runs from `apps/web`. Not run against a database by me (no env, no supabase commands, no campaign folders opened).
- No git operations, no build, no new dependencies.
