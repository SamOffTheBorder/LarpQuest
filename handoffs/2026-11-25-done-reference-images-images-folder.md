# Done: reference images `--images <folder>`

Builder: Claude Sonnet subagent. Needs review by Claude Opus.

## Changed
- `apps/web/scripts/import-reference-images.mjs`: `parseArgs` takes `--images <folder>`; `resolveImage` gets an optional 5th argument `imagesRoot`; new `resolveInImages`; `main` validates the images folder (exists and is a directory, else exit 2 before anything else), indexes the images folder for lookups, and still reads notes from the notes folder. Header and usage text updated.
- `apps/web/scripts/import-reference-images.d.mts`: `resolveImage` 5th param, `parseArgs` result has `images?: string`.
- `apps/web/src/lib/engine/import-reference-images.test.ts`: two new describe blocks appended. Existing tests are unmodified.

## Resolution rules (with `--images`)
Containment root is the real path of the images folder; without `--images` nothing changes (separate code path).
1. Wikilink without a slash: file-name match (case-insensitive) through the images-folder index.
2. Markdown link, or wikilink with a slash: absolute / drive-letter paths are refused ("absolute paths are not allowed"). Otherwise try relative to the note folder; if that lands inside the images folder on a regular file, use it.
3. Otherwise, if the target contains a `..` segment: "path escapes the folder".
4. Otherwise (no `..`): try relative to the images folder (must be inside, else "path escapes the folder"); if no such file, use the target's file name looked up in the images folder (so `Images/mira.png` and `mira.png` find `files/mira.png`).
5. No candidate or not a regular file: "not found in the folder". Finally `realpathSync` of the candidate must be inside the images folder's real path, else "path escapes the folder". Nothing throws.
Secret-section handling is untouched (`analyzeNote` runs on the note text as before).

## Checks
- `npx vitest run src/lib/engine/import-reference-images.test.ts`: exit 0. `Test Files 1 passed (1)`, `Tests 127 passed | 2 skipped (129)`.
- `npm run typecheck`: exit 0 (`tsc --noEmit`, no errors).
- Line endings of the `.mjs`, from a byte read: 402 CRLF, 0 bare LF (was 348 CRLF, 0 LF before).

## Skipped / caveats
- The 2 skipped tests are the symlink tests (the old one and the new `--images` one): this OS refused to create symlinks. The new symlink-escape path is therefore untested here, though it uses the same `realpathSync` + `isInside` check as the existing path.
- I ran vitest and typecheck through the Bash tool (Git Bash), not PowerShell, so there was no NativeCommandError noise.
- The `main` images-folder validation and the dry run end to end were not exercised (no database/network allowed).
- Rule 4's file-name fallback is my choice where the brief left it open; the owner may prefer to drop it.
