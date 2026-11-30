# Review: reference images `--images <folder>`

Reviewer: Claude Opus subagent. Author under review: Claude Sonnet. Date: 2026-11-25.
Brief: `handoffs/2026-11-25-reviewer-reference-images-images-folder.md`. Done note: `handoffs/2026-11-25-done-reference-images-images-folder.md`.

## Verdict

**REQUEST CHANGES.** Containment is sound: no probe got a file outside the images folder's real path, and nothing threw. Without `--images` the logic is unchanged, and the Secret checks are untouched and still run first. Two things block approval:

- The file-name fallback can silently upload the wrong image (finding 1).
- The new symlink test asserts a result the code cannot produce (finding 2).

## Findings (ranked)

### 1. Fix-now: the file-name fallback picks the first same-named file and can upload the wrong character's image

Where: `apps/web/scripts/import-reference-images.mjs:248-251` (`byName`, which uses `Array.find`), `:254` (rule 1), `:263` (rule 4 fallback) and `:366` (the log label shows only `basename(ref.target)`).

The images index is recursive (`listFiles`, `:199-210`). The fallback returns the first file with a matching name in depth-first `readdir` order. On NTFS that is alphabetical order, with folders interleaved among files. Rule 4 discards the folder part of the path. These probe results come from the real module, using synthetic fixtures with `files/Mira/portrait.png` and `files/Tobin/portrait.png`:

| Reference | Result |
|---|---|
| wiki `Images/files/Tobin/portrait.png` (vault-root form) | `Mira\portrait.png`: wrong |
| md `Pics/Tobin/portrait.png` | `Mira\portrait.png`: wrong |
| md `Tobin/nope/portrait.png` | `Mira\portrait.png`: wrong |
| wiki `Tobin/portrait.png` | Tobin's file: correct |
| md `../Images/files/Tobin/portrait.png` (rule 2) | Tobin's file: correct |
| wiki `mira.png`, where both `files/mira.png` and `files/a-reveal/mira.png` exist | `a-reveal\mira.png`; the old path does the same |

This bites in the common case. With Obsidian's default "shortest path when possible" link format, a link gets a folder path only when its file name is ambiguous in the vault. Those are exactly the links where the fallback guesses. The wrong image is uploaded as that character's reference image. The dry-run log says only `portrait.png`, so a review of the dry run will not catch it.

**Recommendation for question 3: keep the fallback, but make it suffix-first, and skip on ambiguity.** For a target with a slash, after the existing steps:
1. Try `resolve(rootReal, <last k segments>)`, from the longest suffix down to two segments, and take the first that is a regular file. `Images/files/Tobin/portrait.png` and `Pics/Tobin/portrait.png` then find `Tobin/portrait.png`. `Images/mira.png` (test `:348`) still works.
2. Only then look up the bare file name, and accept it only when exactly one indexed file has that name. Otherwise return a new error such as `ambiguous name in the folder`.
3. Apply the same unique-or-skip rule to rule 1 (a wikilink without a slash) under `--images`. That is new code, so the old behaviour does not change.

Each suffix candidate still passes through `isInside` and the final `realpathSync` gate. Rule 3 has already refused anything with `..`.

Optionally, log the path of the resolved file relative to the images folder, instead of only the basename, so that a dry run shows which file was picked.

Applying skip-on-ambiguity to the old path (no `--images`, `:222-226`) is an **owner decision**, because it changes current behaviour.

### 2. Fix-now (test): the skipped `--images` symlink test asserts a result the code cannot produce

Where: `apps/web/src/lib/engine/import-reference-images.test.ts:366`.

`wiki('link.png')` resolves by name through `listFiles`, which pushes only `entry.isFile()` Dirents. A symlink's Dirent reports `isSymbolicLink()` true and `isFile()` false, so `link.png` is never indexed. The result is `not found in the folder`, not `path escapes the folder`. On a machine that permits symlinks, this test would fail. Line 367 (`md`) does reach the realpath gate and would pass.

I could not create a file symlink here (EPERM), so this conclusion comes from reading the code. It is backed by the observed Dirent flags for a junction: `isDir:false, isLink:true, isFile:false`.

Fix: expect `toBeDefined()` or `'not found in the folder'` on line 366. Also add a junction-based test, because junctions need no rights and so actually run on this machine. For example: `symlinkSync(outside, join(images, 'jx'), 'junction')`, then expect `md('jx/out.png').error` to be `'path escapes the folder'`. That gives the realpath gate real coverage here. Today both symlink tests are skipped on the only machine this runs on.

### 3. Owner decision (low): a hard link to an outside file is accepted

Where: `import-reference-images.mjs:266-269`.

A hard link created inside the images folder (`linkSync`, which needs no rights) to a file outside it resolves and would be uploaded. `realpathSync` returns the in-folder name, because a hard link is the same file under a second name. This is not on the standard's list. Planting it needs write access to the images folder, and anyone with that access could simply copy the file.

Recommendation: no change. If wanted, `statSync(candidate).nlink > 1` could be refused, at the cost of refusing legitimately deduplicated files.

### 4. Owner decision (low, optional polish): `--images=x` is rejected with the generic usage line

Where: `import-reference-images.mjs:306` and `:309-310`.

`--images=pics` falls through to the unknown-flag check and exits 2 with the usage line. That line does show `--images <images-folder>`, so the rejection is clear enough. A one-line specific message, such as "use --images <folder>, not --images=", would be friendlier. Not blocking.

### 5. Info (no action needed)

- Rule 3 (`:259`) refuses any target containing a `..` segment that rule 2 did not accept, even when the path would stay inside the images folder. For example, `x/./../mira.png` gives `path escapes the folder`. This is a safe over-refusal. It also refuses legitimate `../` links when the images folder is reached through a junction, because the note-relative path is lexical while the root is real.
- `isInside` (`:194-197`) refuses file names that begin with `..`, such as `..a.png`, because of `rel.startsWith('..')`. This was already the case before the change, and it is safe.
- Files reachable only through a junction or symlink inside the images folder are not indexed for name lookup (`:204-205`). Path references through an inward-pointing junction are accepted, and a junction loop does not hang the walk.
- `wiki C:x.png` (no slash) goes to the name lookup and reports `not found`, not `absolute paths are not allowed`. This is safe.
- `listFiles(imagesReal)` (`:342`) will throw if the images folder holds an unreadable subfolder, for example when pointed at a drive root. That happens before any upload, and the notes folder has the same behaviour. It is not a bad-reference case.

## Answers to the questions

1. **Containment: sound.**
   - The final gate (`:267-268`) is `realpathSync(candidate)` followed by `isInside(rootReal, real)`. Every branch passes through it, rule 2 included.
   - `isInside` uses `path.relative`, which compares case-insensitively on win32. There is no string-prefix check that could be wrong. The sibling `files2` gives `..\files2` and is refused.
   - Probed with `isInside`: sibling false, case variant true, case-variant sibling false, root with a trailing separator against the sibling false. An upper-cased images root still resolves.
   - Rule 2 accepting a note-relative path is safe, because the realpath gate re-checks it. A note-relative path through a junction inside the images folder that points outside was refused.
   - Windows segment tricks, with `/` or `\`, in first or later positions: `.. `, `..  `, `.. .`, `...`, `..` followed by U+3000, `..:`, `..::$INDEX_ALLOCATION`, `x/.. /.. /parent.png`. None resolved outside, and `existsSync` was false for all the trick forms.
   - Absolute and device forms, all refused as absolute: absolute paths with either slash, `\\localhost\c$`, `//localhost/c$`, `\\?\`, `\\.\`, `\x.png`, `/x.png`, `\\server\share`, and drive-relative `C:x.png` in a markdown link.
2. **Junctions: tested, refused.**
   - Setup: `images/files/jx` is a directory junction to an outside folder, created with `symlinkSync(..., 'junction')`, which is equivalent to `mklink /J` and needs no admin.
   - `md jx/out.png`, `wiki jx/out.png` and rule 2 `../images/files/jx/out.png` all give `path escapes the folder`.
   - `wiki out.png` and `md Images/jx/out.png` give `not found`, because the index does not descend into junctions.
   - When the images root itself is a junction, lookups work and escapes through it are refused.
   - A junction pointing at a file does not resolve (`existsSync` false), so the result is `not found`.
   - File symlinks: **not tested.** The OS refused them with EPERM, as it did for the builder.
3. **Index and ambiguity:** the index is recursive and the first match wins. This can silently upload the wrong image, as shown in finding 1. Recommendation: keep the fallback, make it suffix-first, and skip on ambiguity.
4. **parseArgs** (unit calls and real `main` runs):
   - `--images` as the last argument is rejected with usage, exit 2.
   - Folder names with spaces are accepted. `06 Images/files` and `C:\Vault\06 Images\files` with `--apply` both parse correctly.
   - `--images=x` is rejected with usage, exit 2; see finding 4.
   - These are also rejected: a duplicate `--images` (in either form), an empty value, `--IMAGES`, a third positional argument, and no positional arguments.
   - A value starting with a single `-` is accepted.
   - `['--images', <uuid>, 'notes']` is rejected, because the UUID is taken as the folder value.
5. **Without `--images`: unchanged.** I diffed the logic against the approved round-8 file with `diff --strip-trailing-cr`. That file is `fix7.mjs`, which was byte-identical to the file approved last round. The changed hunks are:
   - the header and usage text;
   - `resolveImage`'s doc comment, plus a dispatch that applies only when `imagesRoot !== undefined` (`:218-219`; lines `:220-242` are the old body, unchanged);
   - the new `resolveInImages`;
   - `parseArgs`, where the loop yields the same flags and positional arguments when `--images` is absent;
   - the `main` images validation, which runs only when `args.images` is set;
   - `noteFiles`, which equals the old `fileIndex` when there is no images folder;
   - the extra argument in the `resolveImage` call.

   No line mentioning Secret, `analyzeNote` or headings changed, and `analyzeNote` (`:349`) still runs before `resolveImage` (`:365`). The only visible difference without `--images` is the usage text, which now lists `--images`.

## Checks run

- **Vitest**, in PowerShell from `apps/web`: `npx vitest run src/lib/engine/import-reference-images.test.ts`. Exit 0. `Test Files 1 passed (1)`, `Tests 127 passed | 2 skipped (129)`. The two skipped tests are the symlink tests.
- **Line endings**, from a node byte count of the `.mjs`: `{ crlf: 402, bareLF: 0, bareCR: 0 }`.
- **Probe 1**, against the real module: `<scratchpad>\imgrev\probe.mjs`. Fixtures were synthetic, in `%TEMP%\imgrev-*` and `%TEMP%\imgrev-amb-*`. It covered junctions, a junction loop, a junction as the images root, a hard link, Windows segment tricks, sibling and case checks, absolute, UNC and device forms, odd input (NUL bytes, 5000-character names, `CON`/`NUL`, ADS, colons), ambiguity, and `parseArgs`. Exit 0. Nothing threw.
- **Probe 2**: `<scratchpad>\imgrev\probe2.mjs`, with fixtures in `%TEMP%\imgrev2-*`. It covered a junction pointing at a file, `..` and trailing-space segments in later positions, and real `main` runs.
  - The `main` runs used fake `NEXT_PUBLIC_SUPABASE_URL=http://localhost:1`, a fake key, and `globalThis.fetch` stubbed to throw. No `.env` was read and nothing reached the network.
  - Results: images folder missing gives exit 2, `Images folder not found or not a folder.`; images path is a file gives the same; notes folder missing gives exit 2, `Folder not found.`. Every run exits before `createClient`.
- Here `<scratchpad>` is `C:\Users\blaze\AppData\Local\Temp\claude\6388c8bf2949e4cb\29a2074f-ad7b-4d68-b103-8ee52b1f8f46\scratchpad`.

## Not tested

- **File symlinks:** creation was refused with EPERM (no Developer Mode or privilege). Finding 2 is therefore from code reading plus the junction Dirent behaviour.
- **A full `main` dry run** past the images validation: it needs a database, which was not allowed.
- **Typecheck:** not rerun. The `.d.mts` change was read and is consistent (5th `imagesRoot?: string` parameter, `images?: string` in the result).
- **Non-NTFS file systems:** the order of `readdir` results, and so which duplicate wins, was not checked.

## Rule compliance

No git, build, database or network calls, and no model or agy calls. No `--apply`. No `.env*` file was read. No vault, `HunterXHunterLarp/`, `NarutoLarp/` or `StoryForgeLoginTest` was opened. No Secret section was read. The files under review were not edited. Probes and fixtures live only in the scratchpad and `%TEMP%`.
