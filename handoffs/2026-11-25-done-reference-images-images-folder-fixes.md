# Done: reference images `--images` round 2 fixes

Builder: Claude Sonnet subagent. Date: 2026-11-25. Handoff: `handoffs/2026-11-25-builder-reference-images-images-folder-fixes.md`.

## Fixes

Files: `apps/web/scripts/import-reference-images.mjs` (CRLF kept), `apps/web/scripts/import-reference-images.d.mts`, `apps/web/src/lib/engine/import-reference-images.test.ts`.

1. **Duplicate names** (`.mjs`): new `relPath` (line 212) and `findBySuffix` (lines 218-232). Used by `resolveImage` for a bare wikilink without `--images` (line 243) and by `resolveInImages` for a bare wikilink (line 269) and for the name fallback of a path reference (line 283). It indexes the files by path relative to the searched folder, tries the longest whole-segment suffix first, down to the bare name, compared case-insensitively. A unique hit is used; several hits give `ambiguous: N files match in the folder`; none gives `not found in the folder`. The result of `resolveImage` now also carries `rel` (path relative to the searched folder, forward slashes; `.d.mts` updated). `main` logs `rel` for uploaded, planned, already-imported and non-image skip lines, and the full reference text for an ambiguous skip (no note text).
   - **Root cause:** the file index was keyed by bare file name and `Array.find` took the first match in `readdir` order. The path form of a reference was discarded (`basename(ref.target)`), so `Tobin/portrait.png` resolved to `Mira/portrait.png`.
   - Applied with and without `--images`. Without `--images`, only the bare-wikilink lookup could pick a duplicate (path references never fell back to a name), so only that changed.
2. **Wrong expectation** (test, the `--images` symlink test): the wiki expectation is now `not found in the folder`. The file symlink test is still skipped here (EPERM), so the reason is confirmed by the junction Dirent flags in the review plus the code (`listFiles` pushes only `isFile()` entries), and by the new junction test, where `wiki('out.png')` through the junction also gives not found.
3. **Junction test** (test, directly after the symlink test): creates `images/jx` as a junction to the outside folder with `symlinkSync(target, link, 'junction')`; skips with the error text if refused. Checks `md('jx/out.png')`, `wiki('jx/out.png')`, the rule 2 form, `wiki('out.png')` and `md('Images/jx/out.png')`: none returns a path, and `md('jx/out.png')` is `path escapes the folder`. It ran and passed here.
4. **`--images=x`** (`.mjs` line 329): returns `--images takes its value as the next argument (use --images <folder>)`; `main` exits 2 as before. Test added.

New tests: `duplicate file names never pick the wrong image` (suffix matching, whole segments, ambiguity counts, no-`--images` ambiguity) and the `--images=x` test.

## Existing tests changed

Only the one assertion for fix 2 (`--images` symlink test, wiki line). No existing test asserted first-match behaviour for duplicate names.

## Checks (PowerShell, from `apps/web`)

- `npx vitest run src/lib/engine/import-reference-images.test.ts`: exit 0. `Test Files 1 passed (1)`, `Tests 133 passed | 2 skipped (135)`. The two skips are the two file-symlink tests (EPERM). The junction test ran.
- `npm run typecheck`: exit 0 (`tsc --noEmit`, no errors). An earlier run failed on `rel` missing from the `.d.mts`; fixed.
- `.mjs` line endings by byte read: `{ crlf: 426, bareLF: 0 }`.

## Notes and skipped

- On a case-insensitive disk, `rel` keeps the case used in the reference when it resolved by direct path (for example `mira/portrait.png`), because `realpathSync` does not normalise case. The test compares in lower case.
- `xTobin/portrait.png` falls to the bare name `portrait.png` and is reported ambiguous when several files share it (by design: the shorter suffix is tried after the longer fails).
- Not run: `--apply`, a full `main` dry run (needs the database), git, build. Hard links and the Secret checks were not touched.
