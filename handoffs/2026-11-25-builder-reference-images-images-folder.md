# Handoff: reference images `--images <folder>` option

To: Builder (Claude Sonnet subagent). Review by Claude Opus afterwards.
Date: 2026-11-25. Project root: `c:\Users\blaze\OneDrive\Desktop\Projects\LarpQuest`, app in `apps/web`.

## Why

A dry run of `apps/web/scripts/import-reference-images.mjs` on a real vault found 0 images to upload. Every reference was skipped as "not found in the folder". The cause: the images live in a sibling folder, for example `06 Images/files`. The importer looks only inside the character-notes folder it is given. The owner does not want vault files moved or edited, so the importer needs a way to name the images folder.

## Read

- `apps/web/scripts/import-reference-images.mjs`: in particular `resolveImage` at about line 211, the file index built at about line 200, `parseArgs` at about line 259 and `main`.
- `apps/web/scripts/import-reference-images.d.mts`
- `apps/web/src/lib/engine/import-reference-images.test.ts`
- `handoffs/2026-11-25-done-reference-images-fixes-7-review.md`, for how the Secret-section checks work. Do not weaken any of them.

## In scope

1. **The option:** `--images <folder>`, optional and given at most once. Update `parseArgs`: it currently treats every `--x` as a bare flag, so handle the value. Update the usage text and the `.d.mts` types.
2. **When `--images` is given:**
   - Image references in a note resolve against the images folder. Use the same matching rules as today: a wikilink by file name through the file index, and a markdown link by relative path. Where a relative path cannot apply, use the file name inside the images folder, and say in the done note exactly what you chose.
   - The notes folder is still where notes are read from, and the Secret-section skips still use the note text exactly as today.
3. **Containment:** a resolved image must be a regular file whose real path (after symlinks, using `realpathSync`) is inside the real path of the images folder. Without `--images`, it must be inside the notes folder, as today.
   - Refuse `..`, absolute paths and symlinks that escape, with the existing "not found in the folder" style of skip. Never throw on them.
   - The images folder must exist and be a directory, or the script exits with a clear error before doing anything.
4. **Behaviour unchanged without `--images`:** every existing test must still pass unmodified.
5. **Tests** with synthetic fixtures under the OS temp directory only:
   - wikilink and markdown references resolved from a sibling images folder;
   - a missing image;
   - `..` traversal out of the images folder;
   - an absolute path;
   - a symlink pointing outside: create it inside a try block and skip that test if the OS refuses symlinks, saying so;
   - a note whose Secret section mentions an image, which is still skipped when `--images` is used;
   - `parseArgs` with `--images` missing its value, given twice, and alongside `--apply`.
6. **Line endings:** keep the `.mjs` file's line endings exactly as they are on disk. It is CRLF; check with a byte read, not your editor's view.

## Out of scope

- Never open `HunterXHunterLarp/` or read any Secret section. Use synthetic fixtures only.
- No `--apply` runs, no uploads, no database.
- No build, git (including stash), network, real model or agy calls. Do not restart any process.
- The known owner-decision limits (look-alike letters, very long lines, `display:none`) are not to be changed.

## Acceptance checks

From `apps/web`, in PowerShell, run these and paste the real output:
- `npx vitest run src/lib/engine/import-reference-images.test.ts`
- `npm run typecheck`

Also report the `.mjs` line-ending check: the number of CRLF line endings and the number of bare LF ones.

## Return

Write the done note at `handoffs/2026-11-25-done-reference-images-images-folder.md`. It covers:
- what changed, with files;
- the resolution rules you chose;
- the check output;
- anything skipped.

If blocked, write the blocker there and stop.
