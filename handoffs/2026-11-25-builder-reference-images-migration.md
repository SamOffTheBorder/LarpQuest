# Builder handoff: reference image data, import script and upload hardening (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-reference-images-migration.md

## Why

The owner says chapter images don't look like the characters. Local data check: `entity_reference_images` has 0 rows, so no render has ever had a reference picture. Owner decisions: add `entities.aliases` (yes), `chapter_images.batch_id` (yes), a character's reference images are the images embedded in that character's note in the HxH campaign's `04 Characters` folder (image files only), same-name ties send the oldest character's image (already the behaviour), and the upload hardening job is approved.

## Read first

- `apps/web/src/lib/engine/character-refs-loader.ts`, `character-refs.ts`, `entity-images.ts`, `apps/web/src/app/stories/[storyId]/image-actions.ts`, `reference-images.tsx`
- Reviews: `handoffs/2026-11-25-done-image-character-refs-fixes-2-review.md` (findings 1 and 2)
- Existing migrations in `supabase/migrations/` for the RLS pattern (gated through `story_members`)

## Scope

1. One new migration: `entities.aliases text[] not null default '{}'`; `chapter_images.batch_id uuid` (nullable, indexed; existing rows stay null); `entity_reference_images.is_primary boolean not null default false` with a partial unique index (one primary per entity). Keep or extend RLS so nothing is reachable outside `story_members`. No data changes in the migration.
2. Loader: pick the entity's primary image if one exists, else the oldest. Fix the `localeCompare` timestamp sort (finding 1): compare with `Date.parse` or plain `<`, keep the id tie-break. Match characters by name or any alias.
3. Upload hardening (finding 2): `entityId` must be a UUID of a character in that story; accept only png, jpeg, webp, checked by the bytes before upload; extension from the detected type; reject everything else with a clear error.
4. Import script `apps/web/scripts/import-reference-images.mjs`: given a story id and a folder of character notes, for each note find embedded image files (Obsidian `![[file.png]]` and markdown `![](path)`), resolve them inside the vault folder only (no path escape), match the note to the story's character by name or alias, upload to `entity-reference-images` at `<story>/<entity>/<uuid>.<ext>`, insert the row, mark the first image of each note primary. Dry run by default (prints what it would do, uploads nothing); `--apply` to write. Skip any image already imported (same file hash). The script must ignore everything under any heading containing "Secret" and never print note text, only file names and character names.
5. Tests for the loader pick, the upload checks, and the script's parsing and path checks (test fixtures only, never real campaign files).

## Out of scope

`chapter-illustration*`, `image-prompts*`, `turns.ts`, `chapter-images.tsx` (another Builder is working there), `agy-image-bridge*`, `voice-lab*`, `src/lib/world-map/`, usage files.

## Rules

Project rules 1-8. Never open the campaign folders (`HunterXHunterLarp/`, `NarutoLarp/`); the Manager runs the script. No `.env*` reads, no build, database or supabase commands (don't apply the migration), no real model calls, no new dependency, no git.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. Name the migration file and say how the Manager should apply it locally (not `db reset`).

## If blocked

Write the done note saying what blocked you, then stop.
