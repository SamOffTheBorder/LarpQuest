# Builder handoff: reference-image review fixes (2026-11-25)

To: Builder (Claude Sonnet). Reviewer afterwards: Claude Opus.
Done note at handoffs/2026-11-25-done-reference-images-fixes.md

## Why

The review `handoffs/2026-11-25-done-reference-images-migration-review.md` asked for changes. Finding 1 is a privacy blocker: the import script's Secret filter misses many heading layouts, so an image placed only under a Secret section could be uploaded.

## Read first

- The review above (findings 1, 2, 3, 5, 6, 7)
- `apps/web/scripts/import-reference-images.mjs` (+`.d.mts`, its test), `apps/web/src/app/stories/[storyId]/entities/[entityId]/page.tsx`, `image-actions.ts`, `entity-images.ts`, `apps/web/next.config.*`

## Scope

1. **Secret filter, fail closed (F1).** Detect headings whatever the code-fence state; allow up to 3 leading spaces and any number of `>` prefixes; handle setext headings, Obsidian callouts whose type or title contains "secret" (`> [!secret]`, `> [!note] Secret`), HTML headings, a bold label line such as `**Secrets:**`, and a leading byte-order mark. Strip from the Secret heading to the next heading of the same or higher level (or the end). Safety net: if the word "secret" (any case) still appears anywhere in the stripped text, skip every image of that note and report the note as skipped (by file name only, never its text). One test per layout the review lists, built from made-up text only.
2. **Local URL check (F2).** Use `new URL(url).hostname` and accept only `localhost`, `127.0.0.1`, `::1` unless `--allow-remote`. Test the `http://127.0.0.1:1@evil.example` case.
3. **Uploader only on characters (F3).** Show the reference uploader only when the entity type is exactly `character`, the same check the upload action and loader use. Test or assert it where practical.
4. **Wiki embeds with a slash (F5).** Resolve `![[a/b.png]]` relative to the given root folder as well as the note folder, still refusing anything outside the root.
5. **Size limit (F6).** Make the real limit match the 2 MB UI limit by setting the server action body size limit in `next.config` (check `node_modules/next/dist/docs/` for the Next 16 option name). Add a story filter to `listEntityImages`.
6. **Symlink test (F7).** If Windows refuses to create the link, mark the test skipped (`it.skip`/`ctx.skip`) rather than passing silently.

## Out of scope

The migration and `database.types.ts` (approved), the loader, the agy bridge, image prompts, chapter illustration, turns, story settings (another Builder is there).

## Rules

No `.env*` reads, no build, database or supabase commands, never run the script against real folders (fixtures only), never open campaign folders, no git, no new dependency, no real model calls.

## Acceptance checks

From `apps/web`: `npm run typecheck` and `npm test`, real tails in the done note. Show the new Secret tests fail against the old filter (revert temporarily, paste failure, restore).

## If blocked

Write the done note saying what blocked you, then stop.
